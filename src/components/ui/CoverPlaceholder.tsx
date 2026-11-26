/**
 * COVER PLACEHOLDER
 * -----------------
 * Riquadro grafico mostrato quando un articolo non ha una cover valida.
 * Puramente decorativo: nessun testo alternativo dentro il riquadro.
 */
export default function CoverPlaceholder({ className = '' }: { className?: string }) {
    return (
        <div
            aria-hidden="true"
            className={`absolute inset-0 overflow-hidden bg-[#efe8dc] ${className}`}
        >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(181,140,42,0.18),transparent_60%),radial-gradient(ellipse_at_80%_90%,rgba(120,39,46,0.14),transparent_55%)]" />
            <svg
                className="absolute left-1/2 top-1/2 h-1/2 max-h-40 -translate-x-1/2 -translate-y-1/2 opacity-30"
                viewBox="0 0 100 100"
                fill="none"
                stroke="#78272e"
                strokeWidth="0.6"
            >
                <circle cx="50" cy="50" r="44" />
                <ellipse cx="50" cy="50" rx="44" ry="16" />
                <ellipse cx="50" cy="50" rx="16" ry="44" />
                <circle cx="50" cy="50" r="3" fill="#78272e" stroke="none" />
            </svg>
        </div>
    );
}
