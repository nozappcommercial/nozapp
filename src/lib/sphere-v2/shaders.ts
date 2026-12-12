/**
 * SHADER DELLA SFERA V2
 * ---------------------
 * Tutti i dati per nodo stanno in texture float (una riga ogni TEX_W nodi):
 *   tPosFrom   xyz = posizione di partenza, w = ritardo della transizione di posizione
 *   tPosTo     xyz = posizione di arrivo,   w = maschera hover (nodo sotto il mouse + vicini)
 *   tStyle     rgb = colore,                w = raggio del nucleo
 *   tStateFrom x = enfasi, y = visibilità, z = scala, w = ritardo della transizione di stato
 *   tStateTo   x = enfasi, y = visibilità, z = scala
 *   tJourney   x = 1 film visto (o piaciuto), 0.5 pilastro di partenza non segnato; y = "Sei qui"; z = prossima tappa
 * Le transizioni sono guidate da due soli uniform (uMoveT, uStateT) animati da GSAP:
 * nessuna animazione per nodo gestita in JavaScript. Le formule sono replicate in
 * SphereEngineV2.ts (posAt / stateAt) per il picking e le etichette: tenerle allineate.
 */

export const TEX_W = 256;
export const DELAY_MAX = 0.5;

const COMMON = /* glsl */ `
const float DMAX = ${DELAY_MAX.toFixed(2)};
const int TEX_W = ${TEX_W};
uniform sampler2D tPosFrom;
uniform sampler2D tPosTo;
uniform sampler2D tStyle;
uniform sampler2D tStateFrom;
uniform sampler2D tStateTo;
uniform float uMoveT;
uniform float uStateT;

ivec2 nodeCoord(float i) {
    int ii = int(i + 0.5);
    return ivec2(ii % TEX_W, ii / TEX_W);
}

float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
}

float localT(float T, float delay) {
    return easeInOutCubic(clamp(T * (1.0 + DMAX) - delay, 0.0, 1.0));
}

vec3 slerpDir(vec3 a, vec3 b, float t) {
    float d = clamp(dot(a, b), -1.0, 1.0);
    float om = acos(d);
    float so = sin(om);
    if (so < 1e-3) {
        if (d > 0.0) return normalize(mix(a, b, t));
        vec3 p = normalize(cross(a, abs(a.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        float ang = t * 3.14159265;
        return a * cos(ang) + p * sin(ang);
    }
    return (sin((1.0 - t) * om) * a + sin(t * om) * b) / so;
}

vec3 nodePos(float i) {
    ivec2 c = nodeCoord(i);
    vec4 f = texelFetch(tPosFrom, c, 0);
    vec4 to = texelFetch(tPosTo, c, 0);
    float lt = localT(uMoveT, f.w);
    float rf = length(f.xyz);
    float rt = length(to.xyz);
    vec3 dir = slerpDir(f.xyz / max(rf, 1e-5), to.xyz / max(rt, 1e-5), lt);
    return dir * mix(rf, rt, lt);
}

vec3 nodeState(float i) {
    ivec2 c = nodeCoord(i);
    vec4 sf = texelFetch(tStateFrom, c, 0);
    vec4 st = texelFetch(tStateTo, c, 0);
    return mix(sf.xyz, st.xyz, localT(uStateT, sf.w));
}

uniform vec3 uShellR;   // raggi dei tre gusci
uniform vec3 uShellVis; // quanto è visibile ogni guscio (0–1)

/* Quanti gusci (superfici di vetro) si attraversano guardando il punto dalla camera:
   un nodo dietro la superficie di un guscio si vede "attraverso" e diventa più velato */
float layersAhead(vec3 localPos) {
    vec3 c = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 p = (modelViewMatrix * vec4(localPos, 1.0)).xyz;
    float pp = dot(p, p), pc = dot(p, c), cc = dot(c, c);
    float layers = 0.0;
    for (int s = 0; s < 3; s++) {
        float R = uShellR[s];
        float disc = pc * pc - pp * (cc - R * R);
        if (disc <= 0.0) continue;
        float t1 = (pc - sqrt(disc)) / pp;
        if (t1 > 0.0 && t1 < 0.985) layers += uShellVis[s];
    }
    return layers;
}

/* Quanto il punto è rivolto verso la camera: 1 davanti, -1 sul retro */
float facingOf(vec3 localPos) {
    vec4 mv = modelViewMatrix * vec4(localPos, 1.0);
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    return clamp((mv.z - center.z) / max(length(localPos), 1e-3), -1.0, 1.0);
}
`;

export const NODE_VERTEX = /* glsl */ `
${COMMON}
uniform float uHover;
uniform float uHoverT;
uniform float uSelected;
uniform float uFocus;
uniform vec3 uPaper;
uniform sampler2D tJourney;
uniform float uViewH;
attribute float aNode;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vRing;
varying vec3 vJourney;
varying float vCorePx;
varying vec3 vNodeColor;

const float QUAD = 2.6; // il quad copre nucleo + alone (raggio del nucleo = 1 in vUv)

void main() {
    vec3 st = nodeState(aNode);
    float emph = st.x;
    float vis = st.y;
    float scale = st.z;
    if (vis < 0.002) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // fuori dal clip space: non disegnato
        return;
    }

    ivec2 c = nodeCoord(aNode);
    vec4 style = texelFetch(tStyle, c, 0);
    float hoverMask = texelFetch(tPosTo, c, 0).w;
    bool isHover = abs(aNode - uHover) < 0.5;
    bool isSel = abs(aNode - uSelected) < 0.5;
    bool isFocus = abs(aNode - uFocus) < 0.5;

    // Hover: i nodi non collegati al nodo sotto il mouse si attenuano
    emph *= mix(1.0, mix(0.35, 1.0, hoverMask), uHoverT);

    vec3 pos = nodePos(aNode);
    float facing = facingOf(pos);
    // Profondità: velatura per ogni guscio attraversato. Il film aperto resta sempre pieno
    // (anche ruotandogli attorno); i suoi collegati mostrano la profondità ma restano leggibili
    bool focusNode = uSelected > -0.5 && st.x > 0.6;
    float layers = layersAhead(pos);
    // "Sei qui" deve sempre farsi trovare: velatura ridotta anche dentro i gusci
    if (texelFetch(tJourney, nodeCoord(aNode), 0).y > 0.5) layers *= 0.35;
    if (isSel) { facing = max(facing, 0.8); layers = 0.0; }
    else if (focusNode) { facing = max(facing, -0.3); layers *= 0.5; }
    float haze = pow(0.68, layers);
    float depth = facing * 0.5 + 0.5;

    float size = style.w * scale * mix(0.7, 1.08, depth);
    if (isHover) size *= mix(1.0, 1.25, uHoverT);
    if (isSel) size *= 1.12;
    vec4 journey = texelFetch(tJourney, c, 0);
    vJourney = journey.xyz;
    vNodeColor = style.rgb; // colore pieno del guscio (per la spunta dei film visti)
    if (journey.y > 0.5) size *= 1.12; // "Sei qui" un po' più grande

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    // Raggio del nucleo in px: la spunta dei film visti resta leggibile anche sui nodi piccoli
    vCorePx = size * projectionMatrix[1][1] * uViewH * 0.5 / max(-mv.z, 0.05);
    mv.xy += position.xy * size * QUAD;
    gl_Position = projectionMatrix * mv;

    vUv = position.xy * QUAD;
    // Profondità: i nodi sul retro sfumano verso il colore della carta e diventano trasparenti
    vColor = mix(uPaper, style.rgb, mix(0.3, 1.0, depth) * mix(0.35, 1.0, emph));
    vColor = mix(vColor, uPaper, (1.0 - haze) * 0.55);
    vAlpha = vis * mix(0.14, 1.0, smoothstep(-0.65, 0.65, facing)) * mix(0.22, 1.0, emph) * mix(1.0, haze, 0.8);
    if (focusNode) vAlpha = max(vAlpha, 0.5 * vis);
    vRing = isSel ? 1.0 : (isFocus ? 0.85 : (isHover ? 0.6 * uHoverT : 0.0));
    if (isSel || isFocus) vAlpha = max(vAlpha, vis);
}
`;

export const NODE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vRing;
varying vec3 vJourney;
varying float vCorePx;
varying vec3 vNodeColor;
uniform vec3 uInk;
uniform vec3 uGold;
uniform vec3 uEmber;
uniform float uTime;
uniform float uPulse;
uniform vec3 uPaper;

float ringAt(float d, float r, float w, float aa) {
    return 1.0 - smoothstep(w - aa, w + aa, abs(d - r));
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
}

void main() {
    float d = length(vUv);
    float aa = max(fwidth(d), 1e-4);
    float core = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    float glow = exp(-d * d * 0.85) * 0.22;
    float ring = vRing * ringAt(d, 1.5, 0.045, aa);

    // Percorso: film visto (anello e spunta nel colore del guscio), pilastro di
    // partenza (anello sottile), prossima tappa (anello tratteggiato che gira), "Sei qui"
    // (anello che pulsa con alone dorato)
    float seen = step(0.75, vJourney.x);
    float origin = step(0.25, vJourney.x) * (1.0 - seen);
    float visited = seen * ringAt(d, 1.3, 0.09, aa);
    float originRing = origin * ringAt(d, 1.25, 0.04, aa);
    // Spunta in basso a destra: almeno ~7px di raggio anche sui nodi piccoli
    float br = clamp(7.0 / max(vCorePx, 1.0), 0.42, 0.95);
    vec2 bc = vec2(0.9, -0.9);
    float bd = length(vUv - bc);
    float badge = seen * (1.0 - smoothstep(br - aa, br + aa, bd));
    float outline = seen * ringAt(bd, br + 0.05, 0.06, aa) * (1.0 - badge);
    vec2 q = (vUv - bc) / br;
    float cm = min(sdSegment(q, vec2(-0.45, 0.02), vec2(-0.1, -0.34)), sdSegment(q, vec2(-0.1, -0.34), vec2(0.5, 0.34)));
    float caa = aa / br;
    float check = badge * (1.0 - smoothstep(0.13 - caa, 0.13 + caa, cm));
    float ang = atan(vUv.y, vUv.x);
    float dash = step(0.45, fract(ang / 6.2831853 * 10.0 + uTime * 0.12 * uPulse));
    float nextRing = vJourney.z * dash * ringAt(d, 1.62, 0.055, aa);
    float pulse = (0.5 + 0.5 * sin(uTime * 2.2)) * uPulse;
    float here = vJourney.y * ringAt(d, mix(1.7, 2.2, pulse), 0.07, aa) * mix(1.0, 0.35, pulse);
    float halo = vJourney.y * exp(-(d - 1.0) * (d - 1.0) * 1.6) * 0.35;

    float a = max(max(core, glow), max(ring, max(max(visited, nextRing), max(here, halo))));
    a = max(a, max(originRing, max(badge, outline)));
    vec3 col = mix(vColor, uGold, halo * (1.0 - core));
    col = mix(col, uInk, ring * (1.0 - core) * 0.85);
    // Anello del film visto nel colore del suo guscio (un filo più scuro del nucleo)
    col = mix(col, mix(vNodeColor, uInk, 0.18), visited * (1.0 - core));
    col = mix(col, uInk, originRing * (1.0 - core) * 0.8);
    col = mix(col, uGold, nextRing * (1.0 - core));
    col = mix(col, uEmber, here * (1.0 - core));
    col = mix(col, uPaper, outline);
    col = mix(col, vNodeColor, badge); // spunta del colore del nodo
    col = mix(col, vec3(1.0), check);
    float alpha = a * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
}
`;

export const EDGE_VERTEX = /* glsl */ `
${COMMON}
uniform float uHover;
uniform float uHoverT;
uniform float uSelected;
uniform vec3 uTypeMask;
uniform vec3 uTypeColor[3];
uniform vec3 uPaper;
attribute vec3 aMeta; // x = tipo (0 tematico, 1 stilistico, 2 contrasto), y = peso, z = 1 se visibile a riposo
varying vec3 vColor;
varying float vAlpha;

void main() {
    float a = position.x;
    float b = position.y;
    float t = position.z;
    vec3 pa = nodePos(a);
    vec3 pb = nodePos(b);
    vec3 sa = nodeState(a);
    vec3 sb = nodeState(b);

    float ra = length(pa), rb = length(pb);
    vec3 da = pa / max(ra, 1e-5), db = pb / max(rb, 1e-5);
    float ang = acos(clamp(dot(da, db), -1.0, 1.0));
    float bulge = min(0.16, 0.03 + ang * 0.05);
    vec3 p = slerpDir(da, db, t) * mix(ra, rb, t) * (1.0 + sin(3.14159265 * t) * bulge);

    float facing = facingOf(p);
    float layersE = layersAhead(p);
    if (uSelected > -0.5 && min(sa.x, sb.x) > 0.6) { facing = max(facing, 0.1); layersE *= 0.5; }
    float hazeE = pow(0.7, layersE);
    int type = int(aMeta.x + 0.5);
    float mask = type == 0 ? uTypeMask.x : (type == 1 ? uTypeMask.y : uTypeMask.z);
    float base = type == 0 ? 0.34 : (type == 1 ? 0.28 : 0.2);
    float w = clamp(aMeta.y / 1.5, 0.4, 1.0);

    float vis = min(sa.y, sb.y) * mask;
    float emph = min(sa.x, sb.x);
    float alpha = base * w * mix(0.12, 1.0, emph);

    bool touchesSel = abs(a - uSelected) < 0.5 || abs(b - uSelected) < 0.5;
    bool touchesHover = abs(a - uHover) < 0.5 || abs(b - uHover) < 0.5;
    // Linee non a riposo: solo con un capo selezionato o sotto il puntatore
    bool rest = aMeta.z > 0.5;
    if (!rest) alpha = 0.0;
    if (touchesSel) alpha = max(alpha, 0.85);
    if (touchesHover) alpha = mix(alpha, max(alpha, 0.7), uHoverT);
    else alpha *= mix(1.0, 0.45, uHoverT);

    alpha *= vis * mix(0.08, 1.0, smoothstep(-0.7, 0.55, facing)) * mix(1.0, hazeE, 0.8);
    vAlpha = alpha;
    vColor = mix(uPaper, uTypeColor[type], mix(0.45, 1.0, facing * 0.5 + 0.5));
    vColor = mix(vColor, uPaper, (1.0 - hazeE) * 0.5);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const EDGE_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
    if (vAlpha < 0.004) discard;
    gl_FragColor = vec4(vColor, vAlpha);
}
`;

/* Guscio come sfera di vetro: un quad rivolto alla camera nel centro della sfera; per ogni
   pixel si calcola la distanza del raggio dal centro → bordo netto, alone interno, velo leggero */
export const SHELL_VERTEX = /* glsl */ `
uniform float uR;
varying vec3 vView;
varying vec3 vCenter;
void main() {
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 v = c;
    v.xy += position.xy * uR * 1.5;
    vView = v.xyz;
    vCenter = c.xyz;
    gl_Position = projectionMatrix * v;
}
`;

export const SHELL_FRAGMENT = /* glsl */ `
uniform float uR;
uniform vec3 uColor;
uniform float uAlpha;
varying vec3 vView;
varying vec3 vCenter;
void main() {
    vec3 dir = normalize(vView);
    float b = dot(dir, vCenter);
    float d2 = dot(vCenter, vCenter) - b * b;
    float x = sqrt(max(d2, 0.0)) / uR; // 0 al centro, 1 sul bordo della sfera
    float aa = max(fwidth(x) * 1.5, 1e-4);
    float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, x);
    float rim = smoothstep(0.78, 1.0, x) * inside;
    float edge = 1.0 - smoothstep(0.0, aa * 2.0, abs(x - 1.0));
    float a = (inside * 0.022 + rim * 0.07 + edge * 0.3) * uAlpha;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor, a);
}
`;
