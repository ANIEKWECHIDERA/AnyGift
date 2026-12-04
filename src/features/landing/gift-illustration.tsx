export function GiftIllustration() {
  return (
    <figure className="gift-scene">
      <svg
        viewBox="0 0 400 340"
        fill="none"
        role="img"
        aria-label="A gift tied with a ribbon, surrounded by botanical sprigs"
      >
        <circle
          cx="200"
          cy="172"
          r="126"
          stroke="currentColor"
          strokeOpacity=".12"
        />
        <circle
          cx="200"
          cy="172"
          r="104"
          stroke="currentColor"
          strokeOpacity=".12"
          strokeDasharray="2 8"
        />
        <g
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M107 271C75 247 65 211 72 168M72 215C52 212 45 200 43 186C60 188 68 198 72 215ZM72 193C83 183 87 172 83 159C71 169 69 180 72 193ZM85 244C68 245 57 237 50 225C66 222 78 230 85 244ZM91 250C99 236 99 223 93 213C82 226 83 239 91 250Z"
            fill="var(--background)"
          />
          <path
            d="M291 271C323 247 333 211 326 168M326 215C346 212 353 200 355 186C338 188 330 198 326 215ZM326 193C315 183 311 172 315 159C327 169 329 180 326 193ZM313 244C330 245 341 237 348 225C332 222 320 230 313 244ZM307 250C299 236 299 223 305 213C316 226 315 239 307 250Z"
            fill="var(--background)"
          />
          <rect
            x="116"
            y="163"
            width="168"
            height="112"
            rx="8"
            fill="var(--surface)"
          />
          <path d="M189 172H211V275H189Z" fill="var(--accent)" />
          <rect
            x="107"
            y="143"
            width="186"
            height="33"
            rx="6"
            fill="var(--surface)"
          />
          <path d="M187 143H213V176H187Z" fill="var(--accent)" />
          <path
            d="M200 141C178 140 144 131 148 112C154 88 188 106 200 141ZM200 141C222 140 256 131 252 112C246 88 212 106 200 141Z"
            fill="var(--background)"
          />
          <path d="M200 143C182 150 173 160 168 173M200 143C218 150 227 160 232 173" />
          <path
            d="M238 186L258 194L249 225L229 217L238 186Z"
            fill="var(--accent)"
          />
          <path d="M243 190L229 166" />
          <path
            d="M190 74H202M196 68V80M288 112H298M293 107V117M104 111H112M108 107V115"
            strokeOpacity=".6"
          />
          <path d="M126 285H274" strokeOpacity=".3" />
        </g>
      </svg>
      <figcaption className="gift-caption">
        A little thought. A lot of joy.
      </figcaption>
    </figure>
  );
}
