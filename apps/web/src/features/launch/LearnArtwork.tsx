/**
 * Theme-aware editorial illustration inspired by classic IPO research textbooks:
 * layered mint hills, faint rising candlesticks, open "IPO" book with bar chart
 * & golden bookmark, and stacked green/gold reference volumes.
 */
export function LearnHeroArtwork({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 640 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMax meet"
    >
      {/* Faint background rolling hills */}
      <path
        d="M0 190C95 140 185 170 295 130C405 90 475 55 565 78C605 88 625 95 640 102V240H0V190Z"
        fill="var(--color-positive)"
        fillOpacity="0.06"
      />
      <path
        d="M0 205C120 165 230 192 340 155C450 118 540 135 640 118V240H0V205Z"
        fill="var(--color-positive)"
        fillOpacity="0.09"
      />
      <path
        d="M0 220C140 195 270 222 410 188C520 162 590 175 640 170V240H0V220Z"
        fill="var(--color-positive)"
        fillOpacity="0.13"
      />

      {/* Subtle candlestick chart silhouette on right sky */}
      <g opacity="0.22" fill="var(--color-positive)" stroke="var(--color-positive)" strokeWidth="2">
        <line x1="452" y1="68" x2="452" y2="112" />
        <rect x="446" y="79" width="12" height="22" rx="2" stroke="none" />

        <line x1="476" y1="54" x2="476" y2="104" />
        <rect x="470" y="64" width="12" height="28" rx="2" stroke="none" />

        <line x1="500" y1="36" x2="500" y2="96" />
        <rect x="494" y="48" width="12" height="36" rx="2" stroke="none" />

        <line x1="524" y1="48" x2="524" y2="102" />
        <rect x="518" y="60" width="12" height="26" rx="2" stroke="none" />

        <line x1="548" y1="26" x2="548" y2="88" />
        <rect x="542" y="38" width="12" height="34" rx="2" stroke="none" />

        <line x1="572" y1="42" x2="572" y2="94" />
        <rect x="566" y="54" width="12" height="24" rx="2" stroke="none" />
      </g>

      {/* Soft ground shadow under books */}
      <ellipse cx="322" cy="214" rx="168" ry="11" fill="var(--color-positive)" fillOpacity="0.16" />
      <ellipse cx="536" cy="204" rx="76" ry="8" fill="var(--color-positive)" fillOpacity="0.14" />

      {/* Stacked Books on Right */}
      <g>
        {/* Bottom golden book */}
        <path
          d="M466 176L578 164L606 178L494 192L466 176Z"
          fill="#E5A91A"
        />
        <path
          d="M466 176L494 192V208L466 192V176Z"
          fill="#C98D0B"
        />
        <path
          d="M494 192L606 178V194L494 208V192Z"
          fill="#FDF4D7"
          stroke="#C98D0B"
          strokeWidth="1.5"
        />
        <path d="M498 197L602 184" stroke="#E5C878" strokeWidth="1.2" />
        <path d="M498 202L602 189" stroke="#E5C878" strokeWidth="1.2" />

        {/* Top green book */}
        <path
          d="M454 148L564 138L590 151L480 163L454 148Z"
          fill="#1B8A5A"
        />
        <path
          d="M454 148L480 163V178L454 163V148Z"
          fill="#0F6B43"
        />
        <path
          d="M480 163L590 151V165L480 178V163Z"
          fill="#EEF7F2"
          stroke="#0F6B43"
          strokeWidth="1.5"
        />
        <path d="M484 168L586 156" stroke="#B7DBC8" strokeWidth="1.2" />
        <path d="M484 173L586 161" stroke="#B7DBC8" strokeWidth="1.2" />
      </g>

      {/* Open IPO Hardcover Book */}
      <g>
        {/* Hardcover spine & back boards */}
        <path
          d="M150 202L192 98C236 90 278 96 318 112C358 96 400 90 444 98L484 202C424 190 368 196 318 212C268 196 210 190 150 202Z"
          fill="#0E6B42"
          stroke="#094D2F"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Spine center crease */}
        <rect x="303" y="202" width="30" height="12" rx="6" fill="#0A5434" />

        {/* Inner page thickness edge */}
        <path
          d="M166 192L202 98C242 92 280 98 318 114C356 98 394 92 434 98L468 192C416 180 364 184 318 202C272 184 218 180 166 192Z"
          fill="#DCE9E1"
        />

        {/* Left white page */}
        <path
          d="M174 185L206 94C244 88 282 94 318 112V198C272 178 220 174 174 185Z"
          fill="#FCFAF4"
          stroke="#CADBD1"
          strokeWidth="1.2"
        />

        {/* Right white page */}
        <path
          d="M462 185L430 94C392 88 354 94 318 112V198C364 178 416 174 462 185Z"
          fill="#F6F4EC"
          stroke="#CADBD1"
          strokeWidth="1.2"
        />

        {/* Center gutter shadow */}
        <path
          d="M312 110L318 112L324 110V199L318 202L312 199V110Z"
          fill="#0E6B42"
          fillOpacity="0.16"
        />

        {/* Left Page Text: "IPO" + clean paragraph bars */}
        <text
          x="222"
          y="128"
          fill="#0E6B42"
          fontFamily="var(--font-display, system-ui, sans-serif)"
          fontWeight="800"
          fontSize="24"
          letterSpacing="0.04em"
          transform="rotate(-5 222 128)"
        >
          IPO
        </text>
        <g fill="#B9C8BF" transform="rotate(-4 220 144)">
          <rect x="212" y="142" width="76" height="5" rx="2.5" />
          <rect x="212" y="153" width="66" height="5" rx="2.5" />
          <rect x="212" y="164" width="72" height="5" rx="2.5" />
          <rect x="212" y="175" width="48" height="5" rx="2.5" />
        </g>

        {/* Right Page Bar Chart */}
        <g transform="rotate(4 378 148)">
          <line x1="340" y1="176" x2="424" y2="176" stroke="#CADBD1" strokeWidth="2" strokeLinecap="round" />
          <rect x="344" y="166" width="9" height="10" rx="1.5" fill="#1C8C58" />
          <rect x="357" y="157" width="9" height="19" rx="1.5" fill="#1C8C58" />
          <rect x="370" y="147" width="9" height="29" rx="1.5" fill="#1C8C58" />
          <rect x="383" y="138" width="9" height="38" rx="1.5" fill="#147A4B" />
          <rect x="396" y="128" width="9" height="48" rx="1.5" fill="#0E6B42" />
          <rect x="409" y="118" width="9" height="58" rx="1.5" fill="#0A5434" />
        </g>

        {/* Golden Ribbon Bookmark */}
        <path
          d="M402 90L422 92L414 140L404 131L392 138L402 90Z"
          fill="#F5B81D"
          stroke="#D69908"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
