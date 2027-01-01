import type { ReactNode } from "react";

// The landing page's service illustrations. They share one flat style and a few accent colors, but
// each has its own setting, time of day and people. Every scene is 400 x 200.

const CORAL = "#e8734a";
const GREEN = "#3f9b7a";
const WOOD = "#c08a52";
const GRAY_HAIR = "#c9ccd6";
const DARK_HAIR = "#2b2230";

function Scene({ background, children }: { background: string; children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 400 200" className="block h-auto w-full">
      <rect width={400} height={200} fill={background} />
      {children}
    </svg>
  );
}

type Head = "short" | "long" | "bun" | "cap" | "hardHat";

type PersonProps = {
  x: number;
  // Where the feet are.
  y: number;
  shirt: string;
  // Where each hand is, measured from the point between the feet.
  left: [number, number];
  right: [number, number];
  head?: Head;
  headwear?: string;
  hair?: string;
  skin?: string;
  pants?: string;
  skirt?: string;
  scale?: number;
  jumping?: boolean;
};

function Person({
  x,
  y,
  shirt,
  left,
  right,
  head = "short",
  headwear = CORAL,
  hair = DARK_HAIR,
  skin = "#c68a5e",
  pants = "#33415f",
  skirt,
  scale = 1,
  jumping = false,
}: PersonProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {head === "long" && <path d="M-15 -100A15 15 0 0 1 15 -100V-78Q0 -72 -15 -78Z" fill={hair} />}
      {head === "bun" && <circle cy={-116} r={7} fill={hair} />}
      {jumping ? (
        <path d="M-6 -42L-10 -22L-20 -8M6 -42L12 -24L6 -6" fill="none" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" stroke={skin} />
      ) : (
        <>
          {skirt && <path d="M-9 -24H9V-4H2V-20H-2V-4H-9Z" fill={skin} />}
          {!skirt && <path d="M-12 -44H12L11 -3H2L0 -32L-2 -3H-11Z" fill={pants} />}
          <path d="M-13 0Q-13 -6 -6 -6H-1V0ZM13 0Q13 -6 6 -6H1V0Z" fill="#fff" />
        </>
      )}
      <rect x={-4} y={-92} width={8} height={12} fill={skin} />
      <path d="M-16 -74Q-16 -85 -6 -85H6Q16 -85 16 -74V-40H-16Z" fill={shirt} />
      {skirt && <path d="M-15 -46H15L20 -18H-20Z" fill={skirt} />}
      {jumping && <path d="M-16 -46H16L18 -26H2L0 -34L-2 -26H-18Z" fill={pants} />}
      <circle cy={-100} r={12} fill={skin} />
      <path d="M-13 -99A13 13 0 0 1 13 -99Q9 -107 1 -106Q-8 -106 -13 -99Z" fill={hair} />
      {head === "cap" && <path d="M-13 -102A13 13 0 0 1 13 -102H22Q22 -98 17 -98H-13Z" fill={headwear} />}
      {head === "hardHat" && <path d="M-14 -102A14 14 0 0 1 14 -102H18V-98H-18V-102ZM-3 -118H3V-102H-3Z" fill={headwear} />}
      {[left, right].map(([handX, handY], index) => {
        const shoulderX = index === 0 ? -12 : 12;
        return (
          <g key={index} strokeLinecap="round">
            <line x1={shoulderX} y1={-77} x2={handX} y2={handY} strokeWidth={8} stroke={skin} />
            <line x1={shoulderX} y1={-77} x2={(shoulderX + handX) / 2} y2={(-77 + handY) / 2} strokeWidth={10} stroke={shirt} />
            <circle cx={handX} cy={handY} r={5} fill={skin} />
          </g>
        );
      })}
    </g>
  );
}

function CheckBadge({ x, y, radius }: { x: number; y: number; radius: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${radius / 10})`}>
      <circle r={10} className="fill-yellow-400" />
      <path d="M-4.5 0.5L-1.3 3.7L4.7 -3.2" fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="stroke-primary-deep" />
    </g>
  );
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${scale})`} d="M0 0A9 9 0 0 1 3 -17A14 14 0 0 1 29 -21A11 11 0 0 1 45 -9A5 5 0 0 1 44 0Z" fill="#fff" opacity={0.85} />;
}

function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x={-3} y={-30} width={6} height={30} fill={WOOD} />
      <circle cy={-46} r={22} fill={GREEN} />
      <circle cx={8} cy={-52} r={12} fill="#fff" opacity={0.15} />
    </g>
  );
}

// Indoors, at the barangay hall: a grandmother is handed a certificate over the counter.
export function DocumentIllustration() {
  return (
    <Scene background="#fdebb8">
      <path d="M0 168H400V200H0Z" fill="#eccb80" />
      {/* Window */}
      <rect x={24} y={24} width={74} height={62} rx={4} fill="#fff" />
      <path d="M30 30H58V80H30ZM64 30H92V80H64Z" fill="#a9d4ee" />
      <path d="M30 80V68Q44 56 58 70V80ZM64 80V70Q80 58 92 66V80Z" fill={GREEN} opacity={0.7} />
      {/* Shelf of folders */}
      <rect x={292} y={78} width={92} height={6} rx={2} fill={WOOD} />
      {[CORAL, "#fff", GREEN, "#fff", CORAL].map((color, index) => (
        <rect key={index} x={298 + index * 13} y={46} width={11} height={32} rx={1.5} fill={color} />
      ))}
      <rect x={366} y={52} width={11} height={27} rx={1.5} transform="rotate(12 371 78)" className="fill-primary" />
      {/* Clock */}
      <circle cx={338} cy={24} r={13} fill="#fff" strokeWidth={4} className="stroke-primary-deep" />
      <path d="M338 17V24L343 27" fill="none" strokeWidth={2} strokeLinecap="round" className="stroke-primary-deep" />
      <Person x={292} y={186} shirt="#2f55a0" left={[-44, -76]} right={[22, -58]} />
      {/* Counter */}
      <rect x={226} y={126} width={174} height={74} className="fill-primary" />
      <rect x={218} y={118} width={182} height={11} rx={3} className="fill-primary-deep" />
      <circle cx={314} cy={163} r={17} className="fill-yellow-400" />
      <circle cx={314} cy={163} r={10} className="fill-primary" />
      <path d="M350 118V104H374V118Z" fill={CORAL} />
      <path d="M355 104L352 88M362 104V86M368 104L373 90" strokeWidth={3} strokeLinecap="round" className="stroke-primary-deep" />
      <Person x={124} y={188} shirt={CORAL} skirt="#8a4b6b" head="bun" hair={GRAY_HAIR} left={[-20, -48]} right={[42, -74]} />
      {/* Certificate */}
      <g transform="rotate(-5 206 84)">
        <rect x={166} y={36} width={78} height={98} rx={4} fill="#fff" stroke="#eccb80" strokeWidth={1.5} />
        <path d="M166 40A4 4 0 0 1 170 36H240A4 4 0 0 1 244 40V46H166Z" className="fill-primary" />
        <circle cx={205} cy={60} r={7} className="fill-yellow-400" />
        <rect x={184} y={73} width={42} height={5} rx={2.5} className="fill-primary-deep" />
        {[85, 93, 101].map((y, index) => (
          <rect key={y} x={176} y={y} width={index === 2 ? 36 : 58} height={4} rx={2} className="fill-primary/25" />
        ))}
        <path d="M177 122Q182 110 186 119T196 118T206 120" fill="none" strokeWidth={2} strokeLinecap="round" className="stroke-primary" />
        <path d="M222 118L219 142L227 136L235 142L232 118Z" fill={CORAL} />
      </g>
      <CheckBadge x={229} y={114} radius={13} />
    </Scene>
  );
}

// At night on the street: a resident reports the uncollected trash under the street light.
export function ComplaintIllustration() {
  return (
    <Scene background="#1d2c54">
      <circle cx={46} cy={38} r={17} fill="#fdebb8" />
      <circle cx={54} cy={33} r={15} fill="#1d2c54" />
      {[[92, 24], [128, 52], [20, 84], [262, 20], [376, 28], [352, 66], [84, 70]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.6} fill="#fff" opacity={0.8} />
      ))}
      {/* Houses */}
      <path d="M0 172V112L28 92L56 112V172ZM66 172V122H112V172ZM340 172V118L370 96L400 118V172Z" fill="#2c3f73" />
      {[[16, 122], [34, 122], [76, 132], [94, 132], [94, 150], [356, 128], [376, 128]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={9} height={11} rx={1} className="fill-yellow-400" />
      ))}
      <path d="M0 172H400V200H0Z" fill="#3d4f80" />
      <path d="M10 187H52M88 187H130M166 187H208M244 187H286M322 187H364" strokeWidth={3} fill="none" stroke="#fdebb8" opacity={0.6} />
      {/* Street light */}
      <path d="M268 40L216 172H336L292 40Z" fill="#fde68a" opacity={0.28} />
      <path d="M334 174V50Q334 32 316 32H290" fill="none" strokeWidth={5} stroke="#8fa2d4" />
      <path d="M264 41L270 29H292V41Z" fill="#8fa2d4" />
      <rect x={268} y={40} width={22} height={4} rx={2} className="fill-yellow-400" />
      {/* Trash */}
      <path d="M236 176Q224 150 246 140L242 131H260L256 140Q276 152 266 176Z" fill={GREEN} />
      <path d="M262 176Q252 156 270 148L267 140H283L280 148Q298 158 289 176Z" fill={CORAL} />
      <path d="M286 176L289 158H307L311 176Z" fill={WOOD} />
      <path d="M289 158L284 151H302L307 158Z" fill="#d9a066" />
      <path d="M222 178Q228 170 234 178ZM314 178L324 172L328 178Z" fill="#fff" opacity={0.8} />
      <path d="M244 124Q240 119 244 114T244 104M276 132Q272 127 276 122T276 112" fill="none" strokeWidth={2.5} strokeLinecap="round" stroke="#bcd17a" />
      <Person x={130} y={180} shirt={GREEN} pants="#101b3a" head="cap" headwear={CORAL} left={[-21, -46]} right={[26, -92]} skin="#b57a50" />
      {/* Megaphone */}
      <g transform="rotate(-8 156 86)">
        <rect x={149} y={79} width={13} height={14} rx={3} fill="#fff" />
        <path d="M161 79L186 67V105L161 93Z" fill={CORAL} />
        <rect x={184} y={65} width={5} height={42} rx={2.5} fill="#fff" />
      </g>
      {/* Alert */}
      <path d="M178 14H232A8 8 0 0 1 240 22V46A8 8 0 0 1 232 54H202L190 64V54H178A8 8 0 0 1 170 46V22A8 8 0 0 1 178 14Z" fill="#fff" />
      <path d="M205 19L219 46H191Z" strokeWidth={3} strokeLinejoin="round" className="fill-yellow-400 stroke-yellow-400" />
      <path d="M205 28V37M205 42V42.5" strokeWidth={3.5} strokeLinecap="round" className="stroke-primary-deep" />
    </Scene>
  );
}

// A sunny day at the covered court: one player shoots while another defends.
export function CourtIllustration() {
  return (
    <Scene background="#bfe3f5">
      <Cloud x={24} y={44} />
      <Cloud x={176} y={32} scale={0.7} />
      <Tree x={18} y={160} scale={1.1} />
      <Tree x={378} y={160} scale={1.2} />
      {/* Bleachers with a crowd */}
      <path d="M52 160V136H78V122H104V108H206V160Z" fill="#fff" opacity={0.75} />
      <path d="M52 136H206M78 122H206" strokeWidth={3} fill="none" className="stroke-primary/50" />
      {[[92, 114, CORAL], [120, 100, GREEN], [142, 100, "#facc15"], [164, 100, CORAL], [64, 128, "#2f55a0"]].map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-8 9Q-8 0 0 0T8 9Z" fill={color as string} />
          <circle cy={-5} r={5.5} fill="#c68a5e" />
          <path d="M-5.800 -5A5.800 5.800 0 0 1 5.800 -5Q0 -9 -5.800 -5Z" fill={DARK_HAIR} />
        </g>
      ))}
      {/* Court */}
      <path d="M0 156H400V200H0Z" fill="#dd8451" />
      <path d="M0 161H400M228 161L196 200M228 176H400" strokeWidth={2.5} fill="none" stroke="#fff" opacity={0.85} />
      {/* Hoop */}
      <path d="M352 172V62L326 48" fill="none" strokeWidth={7} strokeLinejoin="round" className="stroke-primary-deep" />
      <path d="M314 12L328 16V74L314 70Z" fill="#fff" />
      <path d="M314 42L320 44V60L314 58Z" fill={CORAL} />
      <path d="M282 64L288 90M292 64L295 92M302 64L300 92M312 64L306 90M284 73H310M286 82H308" strokeWidth={1.8} fill="none" stroke="#fff" />
      <rect x={278} y={60} width={37} height={5} rx={2.5} fill={CORAL} />
      <path d="M238 30Q262 12 288 46" fill="none" strokeWidth={3} strokeDasharray="1 8" strokeLinecap="round" className="stroke-primary" />
      <ellipse cx={214} cy={182} rx={22} ry={4} className="fill-primary-deep/20" />
      <Person x={214} y={172} shirt="#facc15" pants="#facc15" left={[-7, -131]} right={[27, -129]} jumping />
      <text x={214} y={114} textAnchor="middle" fontSize={17} fontWeight={700} className="fill-primary-deep">
        9
      </text>
      <circle cx={224} cy={34} r={13} fill="#e8833a" stroke="#8c4319" strokeWidth={1.5} />
      <path d="M211 34H237M224 21V47M215 25Q223 34 215 43M233 25Q225 34 233 43" fill="none" strokeWidth={1.5} stroke="#8c4319" />
      <Person x={268} y={188} shirt="#2f55a0" pants="#2f55a0" skin="#a86d45" left={[-22, -116]} right={[30, -98]} scale={0.95} />
      {/* Booked date */}
      <g transform="rotate(-5 72 84)">
        <rect x={34} y={54} width={74} height={70} rx={7} fill="#fff" className="stroke-primary/30" strokeWidth={1.5} />
        <path d="M34 61A7 7 0 0 1 41 54H101A7 7 0 0 1 108 61V69H34Z" className="fill-primary" />
        <path d="M51 48V60M91 48V60" strokeWidth={5} strokeLinecap="round" className="stroke-primary-deep" />
        {Array.from({ length: 12 }, (_, index) => (
          <rect key={index} x={42 + (index % 4) * 15} y={76 + Math.floor(index / 4) * 15} width={11} height={10} rx={2} className="fill-primary/20" />
        ))}
      </g>
      <CheckBadge x={104} y={120} radius={15} />
    </Scene>
  );
}

function ReliefPack({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-5 -24Q-9 -33 -1 -31M5 -24Q9 -33 1 -31" fill="none" strokeWidth={2.5} stroke={color} />
      <path d="M-12 -23Q0 -28 12 -23L15 0H-15Z" fill={color} />
      <path d="M0 -6C-7 -11 -6 -17 -2.500 -17C-1 -17 0 -15.500 0 -14.500C0 -15.500 1 -17 2.500 -17C6 -17 7 -11 0 -6Z" fill="#fff" />
    </g>
  );
}

// A festive ayuda day under a tent, with families lining up for relief packs.
export function AyudaIllustration() {
  const flags = [CORAL, "#facc15", "#fff", "#2f55a0"];
  return (
    <Scene background="#cdeadd">
      <path d="M0 166Q90 128 190 156T400 138V200H0Z" fill="#9fd3bd" />
      <path d="M0 174H400V200H0Z" fill="#7dbfa4" />
      {/* Bunting */}
      <path d="M150 16Q275 50 400 10" fill="none" strokeWidth={1.5} className="stroke-primary-deep/50" />
      {[162, 190, 218, 246, 274, 302, 330, 358].map((x, index) => {
        const t = (x + 7 - 150) / 250;
        const y = (1 - t) ** 2 * 16 + 2 * t * (1 - t) * 50 + t ** 2 * 10;
        return <path key={x} d={`M${x} ${y}H${x + 15}L${x + 7.5} ${y + 17}Z`} fill={flags[index % flags.length]} />;
      })}
      {/* Tent */}
      <path d="M22 66H28V180H22ZM168 66H174V180H168Z" fill="#fff" />
      <path d="M10 70L98 20L186 70Z" fill={CORAL} />
      <path d="M54 70L98 20L142 70Z" fill="#fff" />
      <path d="M82 70L98 20L114 70Z" fill={CORAL} />
      <path d="M10 70H186V76Q175 84 164 76Q153 84 142 76Q131 84 120 76Q109 84 98 76Q87 84 76 76Q65 84 54 76Q43 84 32 76Q21 84 10 76Z" fill={CORAL} />
      <Person x={70} y={182} shirt="#2f55a0" head="cap" headwear="#facc15" left={[-22, -58]} right={[20, -56]} scale={0.95} />
      <Person x={136} y={182} shirt="#2f55a0" head="long" left={[-18, -56]} right={[46, -66]} scale={0.95} />
      {/* Table */}
      <ReliefPack x={52} y={138} color="#facc15" />
      <ReliefPack x={84} y={138} color={GREEN} />
      <ReliefPack x={112} y={138} color="#facc15" />
      <rect x={30} y={137} width={134} height={8} rx={2} fill={WOOD} />
      <path d="M34 145H160V186H34Z" fill="#fff" />
      <path d="M34 145H160V152H34Z" className="fill-primary/25" />
      {/* The line: a mother with her child, then a grandfather with a cane */}
      <Person x={232} y={186} shirt="#facc15" skirt={CORAL} head="long" skin="#b57a50" left={[-44, -66]} right={[24, -44]} />
      <ReliefPack x={185} y={136} color={GREEN} />
      <Person x={272} y={187} shirt={CORAL} pants="#2f55a0" skin="#b57a50" left={[-26, -74]} right={[18, -46]} scale={0.6} />
      <Person x={326} y={186} shirt="#fff" pants="#6b5a4b" hair={GRAY_HAIR} left={[-20, -46]} right={[26, -50]} />
      <path d="M353 186V134Q353 127 346 129" fill="none" strokeWidth={4} strokeLinecap="round" stroke={WOOD} />
      <Person x={378} y={184} shirt={GREEN} head="bun" left={[-18, -46]} right={[18, -46]} scale={0.9} />
    </Scene>
  );
}

// A busy row of small businesses at sunset, with a tricycle passing by.
export function CommunityIllustration() {
  return (
    <Scene background="#fbd3bd">
      <circle cx={316} cy={58} r={30} fill="#fff" opacity={0.55} />
      <path d="M0 160V88H30V70H62V160ZM330 160V76H362V94H400V160Z" fill="#f2b497" />
      {/* Bakery */}
      <rect x={28} y={62} width={92} height={106} fill="#fff" />
      <rect x={40} y={98} width={42} height={36} fill="#fdebb8" />
      <path d="M44 130Q50 118 56 130ZM57 130Q63 118 69 130ZM69 130Q74 120 79 130ZM50 114Q56 103 62 114ZM63 114Q69 103 75 114Z" fill={WOOD} />
      <path d="M40 115H82" strokeWidth={2} stroke={WOOD} />
      <rect x={90} y={100} width={22} height={68} fill={GREEN} />
      <path d="M22 76H126L120 94H28Z" fill={GREEN} />
      <path d="M43 76H64L63 94H41ZM85 76H106L102 94H84Z" fill="#fff" />
      <rect x={48} y={54} width={52} height={16} rx={8} fill={CORAL} />
      {/* Sari-sari store */}
      <rect x={126} y={48} width={124} height={120} className="fill-primary" />
      <rect x={138} y={88} width={100} height={46} fill="#fdebb8" />
      {[CORAL, GREEN, "#facc15", CORAL, "#2f55a0", GREEN, "#facc15"].map((color, index) => (
        <path key={index} d={`M${144 + index * 13.5} 88V93H${140.5 + index * 13.5}V105H${147.5 + index * 13.5}V93H${144 + index * 13.5}Z`} fill={color} />
      ))}
      {/* Nested so the owner is cut off below the counter. */}
      <svg width={400} height={136}>
        <Person x={188} y={206} shirt={CORAL} head="bun" left={[-26, -66]} right={[26, -66]} scale={0.95} />
      </svg>
      <rect x={132} y={132} width={112} height={8} rx={2} fill={WOOD} />
      <path d="M144 132V122H152V132ZM156 132V119H163V132ZM216 132V124H230V132Z" fill={GREEN} />
      <path d="M118 66H258V80A8.750 8.750 0 0 1 240.500 80A8.750 8.750 0 0 1 223 80A8.750 8.750 0 0 1 205.500 80A8.750 8.750 0 0 1 188 80A8.750 8.750 0 0 1 170.500 80A8.750 8.750 0 0 1 153 80A8.750 8.750 0 0 1 135.500 80A8.750 8.750 0 0 1 118 80Z" className="fill-yellow-400" />
      {[135.5, 170.5, 205.5, 240.5].map((x) => (
        <path key={x} d={`M${x} 66H${x + 17.5}V80A8.750 8.750 0 0 1 ${x} 80Z`} fill="#fff" />
      ))}
      <rect x={146} y={36} width={84} height={22} rx={4} className="fill-primary-deep" />
      <rect x={160} y={44} width={56} height={6} rx={3} className="fill-yellow-400" />
      {/* Barbershop */}
      <rect x={256} y={72} width={84} height={96} fill="#8a4b6b" />
      <rect x={264} y={94} width={34} height={38} fill="#fff" opacity={0.85} />
      <path d="M272 104L288 122M288 104L272 122" strokeWidth={3} strokeLinecap="round" stroke="#8a4b6b" />
      <rect x={304} y={94} width={24} height={74} fill="#fdebb8" />
      <rect x={250} y={66} width={96} height={12} rx={3} fill="#fff" />
      <rect x={331} y={96} width={10} height={34} rx={4} fill="#fff" />
      <path d="M331 106L341 98V105L331 113ZM331 121L341 113V120L331 128Z" fill={CORAL} />
      <path d="M0 166H400V200H0Z" fill="#a4677c" />
      <path d="M0 166H400V171H0Z" fill="#fff" opacity={0.4} />
      {/* Tricycle */}
      <g transform="translate(282 190)">
        <path d="M0 -12V-46Q0 -58 12 -58H62Q70 -58 72 -48L76 -12Z" className="fill-yellow-400" />
        <path d="M12 -32V-46Q12 -50 16 -50H34V-32ZM40 -32V-50H58Q63 -50 64 -44L66 -32Z" fill="#fff" />
        <path d="M0 -26H75L76 -18H0Z" fill={CORAL} />
        <path d="M72 -14H100L106 -38H96" fill="none" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" className="stroke-primary-deep" />
        {[16, 60, 102].map((x) => (
          <g key={x}>
            <circle cx={x} cy={-9} r={11} className="fill-primary-deep" />
            <circle cx={x} cy={-9} r={4.5} fill="#fff" />
          </g>
        ))}
      </g>
      <Person x={96} y={190} shirt={GREEN} head="long" skirt="#2f55a0" left={[-20, -44]} right={[22, -42]} scale={0.95} />
      <path d="M110 150H126L128 170H108Z" fill={CORAL} />
      <path d="M113 150Q118 140 123 150" fill="none" strokeWidth={2} stroke={CORAL} />
    </Scene>
  );
}

// A barangay project being built, with an engineer and a resident going over its budget board.
export function TransparencyIllustration() {
  return (
    <Scene background="#2f55a0">
      <Cloud x={34} y={44} scale={0.8} />
      <Cloud x={150} y={28} scale={0.55} />
      <path d="M0 172H400V200H0Z" fill="#e0b070" />
      <path d="M0 172Q40 158 84 172Z" fill={WOOD} />
      {/* Crane */}
      <path d="M150 172V22M162 172V22M150 160L162 142L150 124L162 106L150 88L162 70L150 52L162 34M30 30H196M150 22H162M156 10L60 30M156 10L190 30M156 10V22" fill="none" strokeWidth={3} strokeLinejoin="round" className="stroke-yellow-400" />
      <rect x={180} y={28} width={18} height={13} rx={2} fill="#fff" />
      <path d="M56 30V58" strokeWidth={2} stroke="#fff" />
      <path d="M38 64L56 56L74 64" fill="none" strokeWidth={2} stroke="#fff" />
      <rect x={36} y={64} width={40} height={7} rx={1} fill={CORAL} />
      {/* Building under construction */}
      <rect x={28} y={124} width={104} height={48} fill="#fff" />
      <path d="M28 120H132V126H28ZM28 92H34V120H28ZM61 92H67V120H61ZM94 98H100V120H94ZM126 104H132V120H126ZM28 88H76V94H28Z" fill="#cfd6e6" />
      {[38, 62, 108].map((x) => (
        <rect key={x} x={x} y={136} width={15} height={17} fill="#a9d4ee" />
      ))}
      <rect x={85} y={138} width={16} height={34} fill={GREEN} />
      {/* Barrier */}
      <path d="M124 188V172M164 188V172" strokeWidth={4} stroke="#fff" />
      <rect x={114} y={164} width={60} height={12} rx={2} fill="#fff" />
      <path d="M120 164H130L122 176H114V173ZM142 164H152L144 176H134ZM164 164H174L166 176H156Z" fill={CORAL} />
      {/* Budget board */}
      <path d="M244 130V188M352 130V188" strokeWidth={6} stroke={WOOD} />
      <rect x={228} y={22} width={140} height={112} rx={6} fill="#fff" />
      <path d="M228 28A6 6 0 0 1 234 22H362A6 6 0 0 1 368 28V42H228Z" className="fill-yellow-400" />
      <rect x={240} y={29} width={62} height={6} rx={3} className="fill-primary-deep" />
      {[[24, GREEN], [38, "#2f55a0"], [30, CORAL], [54, "#facc15"]].map(([height, color], index) => (
        <rect key={index} x={242 + index * 16} y={118 - Number(height)} width={11} height={Number(height)} rx={1.5} fill={color as string} />
      ))}
      <path d="M238 119H306" strokeWidth={2.5} strokeLinecap="round" className="stroke-primary-deep" />
      <circle cx={336} cy={74} r={17} fill="none" strokeWidth={10} stroke="#dbe2f0" />
      <path d="M336 57A17 17 0 1 1 319 74" fill="none" strokeWidth={10} stroke={GREEN} />
      <rect x={318} y={104} width={36} height={4} rx={2} className="fill-primary/25" />
      <rect x={318} y={113} width={24} height={4} rx={2} className="fill-primary/25" />
      <Person x={206} y={190} shirt={CORAL} head="hardHat" headwear="#facc15" left={[-20, -46]} right={[38, -92]} />
      <path d="M200 105V148M212 105V148" strokeWidth={4} className="stroke-yellow-400" />
      <Person x={374} y={190} shirt="#fff" head="long" skirt="#8a4b6b" skin="#b57a50" left={[-22, -60]} right={[14, -46]} scale={0.95} />
    </Scene>
  );
}
