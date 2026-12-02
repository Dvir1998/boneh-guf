import { Globe, MessageCircle, Mic, Phone, Users } from 'lucide-react';

type IconProps = { size?: number };
const Instagram = ({ size = 22 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
);
const Youtube = ({ size = 22 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9A28 28 0 0 0 2 12a28 28 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 22 12a28 28 0 0 0-.4-4.8ZM10 15.2V8.8l5.2 3.2Z" /></svg>
);
const Facebook = ({ size = 22 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M13.5 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21h3.1Z" /></svg>
);
const Linkedin = ({ size = 22 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3Zm7 0h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.2 0-2.9-1.8-2.9s-2 1.4-2 2.8V21h-4Z" /></svg>
);
import { useState, type ReactNode } from 'react';
import { Sheet } from './ui';
/** Credits strip: made by Dvir Biton (ExplAIn) in collaboration with the Studio Na'im network. */

/** Studio Na'im's stretching-cat mark, traced to a vector (no background — takes the text colour). */
export function NaimCat({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="205 156 1030 727" className={className} role="img" aria-label="הלוגו של סטודיו נעים" fill="currentColor">
      <path d="M357,878C382,878 399,877 401,877C403,876 413,876 428,876C442,876 453,875 454,874C456,874 466,873 479,873C490,873 507,872 516,872C525,871 536,870 541,870C546,870 552,869 555,868C559,867 566,865 572,865C578,864 588,863 595,862C602,862 609,861 611,860C612,859 619,858 625,857C630,856 639,855 643,855C648,854 653,853 656,852C658,851 663,849 667,849C672,848 679,847 684,847C688,846 694,845 696,844C698,842 703,841 708,841C719,839 728,837 733,835C735,834 740,833 745,832C750,831 756,829 759,828C761,827 766,825 770,825C774,824 779,822 782,821C785,819 790,817 794,817C799,816 803,815 806,812C810,810 814,808 816,807C819,806 822,805 824,804C825,802 829,801 832,800C834,798 838,797 840,796C841,795 845,793 848,792C850,790 854,789 856,788C857,787 861,785 863,784C866,782 873,779 877,776C882,773 890,767 896,764C917,749 925,744 927,742C929,739 941,730 949,725C952,723 957,719 960,717C962,715 966,712 968,710C973,706 987,692 991,687C993,684 996,680 998,679C999,678 1002,673 1005,669C1008,665 1014,657 1019,652C1023,648 1029,642 1031,639C1037,631 1050,618 1059,612C1066,607 1080,601 1089,600C1098,599 1109,604 1116,613C1118,615 1122,620 1123,622C1125,624 1127,627 1128,629C1128,630 1130,633 1132,636C1133,638 1135,643 1136,647C1137,650 1139,654 1140,656C1141,657 1142,660 1143,663C1144,666 1146,670 1147,672C1148,673 1150,678 1150,681C1151,684 1152,689 1154,692C1156,696 1158,703 1160,712C1161,719 1163,727 1164,729C1167,734 1169,749 1169,759C1169,763 1170,767 1170,769C1172,773 1172,778 1170,785C1169,788 1168,794 1168,798C1167,805 1166,807 1163,812C1161,815 1159,821 1158,825C1157,828 1155,834 1154,837C1153,840 1151,845 1149,849C1144,860 1145,866 1152,870C1156,872 1165,872 1170,870C1177,868 1191,857 1194,852C1197,848 1204,827 1207,817C1208,812 1209,807 1210,806C1211,804 1212,801 1212,800C1212,797 1213,791 1217,773C1219,767 1220,748 1221,732C1221,729 1220,724 1220,720C1218,711 1217,699 1214,680C1212,665 1213,658 1218,647C1219,644 1220,641 1220,639C1220,636 1224,617 1226,613C1227,612 1228,608 1228,603C1228,599 1228,593 1230,589C1231,582 1232,578 1232,549C1232,513 1231,502 1227,495C1226,492 1224,487 1223,483C1222,478 1221,473 1219,470C1217,467 1215,462 1214,457C1213,453 1212,448 1211,446C1210,445 1208,441 1207,439C1206,436 1203,430 1200,426C1196,421 1191,413 1188,407C1184,402 1180,396 1178,395C1176,393 1172,390 1170,388C1167,386 1164,384 1162,383C1157,381 1152,376 1151,372C1150,367 1153,353 1157,345C1164,329 1166,326 1167,321C1167,318 1168,313 1170,310C1176,291 1175,292 1176,272C1176,243 1175,236 1165,218C1164,216 1162,212 1160,209C1158,205 1156,201 1154,200C1153,198 1150,195 1148,191C1144,186 1133,176 1131,176C1131,176 1127,174 1124,172C1120,170 1114,167 1111,166C1089,159 1091,159 1076,160C1063,160 1062,160 1057,163C1054,164 1049,166 1045,166C1038,168 1032,171 1021,179C1018,181 1012,185 1008,188C998,193 987,202 971,218C965,223 960,228 959,228C959,228 952,234 945,241C937,248 929,255 927,257C925,258 918,265 911,272C905,278 897,285 894,288C891,290 888,292 887,294C883,298 863,310 857,312C853,313 849,315 847,316C843,318 833,321 820,321C814,321 807,322 806,323C804,323 786,324 760,324C711,324 713,323 713,331C713,338 721,348 727,348C729,348 734,348 738,350C746,352 749,352 768,351C800,350 806,350 809,349C810,348 813,348 815,348C817,348 820,347 823,347C825,346 833,345 840,343C846,342 854,340 856,340C857,339 862,337 866,337C871,336 875,335 878,332C882,330 886,328 888,327C891,326 894,325 896,324C897,322 901,321 904,320C906,318 910,317 911,316C913,315 916,313 919,312C922,311 925,308 927,307C929,306 931,303 933,302C942,296 955,287 959,282C962,280 966,277 969,275C971,273 974,271 975,270C976,268 979,266 982,264C985,262 991,256 996,251C1001,246 1008,241 1011,239C1014,237 1020,233 1024,230C1029,227 1034,224 1038,223C1042,222 1046,221 1048,220C1052,217 1067,215 1078,216C1086,216 1087,216 1093,221C1101,226 1109,236 1111,243C1114,252 1115,270 1113,276C1112,279 1112,284 1112,287C1112,289 1111,294 1109,298C1108,301 1106,307 1105,311C1104,314 1102,320 1099,324C1097,327 1096,331 1096,332C1096,332 1094,335 1093,338C1091,341 1089,345 1087,347C1084,353 1078,359 1072,360C1069,361 1065,362 1064,363C1060,366 1055,367 1044,369C1039,369 1034,370 1032,372C1030,373 1024,375 1020,376C1015,377 1009,378 1007,379C1006,380 1001,382 997,382C992,383 988,385 985,387C982,389 977,391 975,392C972,393 969,395 968,396C966,397 962,398 959,399C955,400 950,402 948,404C945,405 942,407 940,407C939,408 937,409 935,411C933,412 930,414 928,416C925,417 922,419 920,420C918,422 916,424 914,425C897,436 869,465 860,479C853,490 843,505 836,515C833,519 830,524 829,527C828,529 825,534 822,537C819,541 816,545 816,548C815,551 811,557 806,561C804,563 800,570 800,571C800,572 798,576 796,579C794,582 792,586 792,588C791,590 788,594 785,598C782,601 779,606 778,608C777,611 774,616 772,620C769,623 765,630 762,634C755,646 732,668 718,677C704,685 702,686 692,691C679,696 672,698 668,696C664,695 658,687 656,680C652,672 646,662 644,662C640,661 633,670 631,677C629,684 621,686 604,682C600,681 592,679 587,678C582,676 576,676 574,676C543,680 543,680 535,688C532,691 529,695 529,697C528,698 527,701 527,702C526,704 524,707 521,709C519,711 515,716 513,719C508,726 504,729 499,729C491,729 484,736 484,744C484,749 488,763 491,767C493,769 494,772 495,775C496,777 498,782 500,785C504,792 505,798 503,803C502,806 501,807 496,808C493,809 489,811 487,812C486,813 483,814 480,815C477,816 473,818 472,819C470,820 462,822 456,824C449,825 442,827 440,828C436,830 431,831 420,833C415,833 410,834 408,836C406,837 400,838 395,839C391,839 382,840 376,841C371,842 365,843 364,844C355,848 286,850 237,848C214,847 211,848 209,860C208,866 210,869 217,873C226,880 223,880 272,879C297,879 335,878 357,878Z" />
    </svg>
  );
}

/** ExplAIn wordmark in the brand colours: Expl + AI + n. */
export function ExplainMark({ className = '' }: { className?: string }) {
  return (
    <span className={`ltr font-extrabold tracking-tight ${className}`} role="img" aria-label="ExplAIn">
      <span style={{ color: '#d4a853' }}>Expl</span><span style={{ color: 'var(--ai-ink)' }}>AI</span><span style={{ color: '#d4a853' }}>n</span>
    </span>
  );
}

const PHONE = '972585777177';
const WA_TEXT = 'היי דביר, הגעתי מאפליקציית בונה גוף 💪';
const NAIM_URL = 'https://www.naim.org.il/';

/** Dvir's links — checked Dec 2026 against dvirbiton.netlify.app and his public profiles; he confirmed both Instagram accounts. */
type LinkItem = { label: string; sub: string; href: string; Icon: (p: IconProps) => ReactNode; color: string; handle?: boolean };
const LINK_GROUPS: { title: string; items: LinkItem[] }[] = [
  { title: 'האתר והקהילה', items: [
    { label: 'האתר שלי', sub: 'הרצאות, ליווי אישי, מדריכים ועדכוני AI', href: 'https://dvirbiton.netlify.app/', Icon: Globe, color: '#d4a853' },
    { label: 'קהילת הוואטסאפ', sub: 'מעל 5,000 חברים · עדכוני AI בעברית', href: 'https://chat.whatsapp.com/KuDn3E6xwnsHpzD15rI0pW', Icon: Users, color: '#25d366' },
    { label: 'ערוץ הוואטסאפ', sub: 'עדכונים קצרים על כלי AI', href: 'https://whatsapp.com/channel/0029VajI87m84Om3cCnfPX1P', Icon: MessageCircle, color: '#25d366' },
  ] },
  { title: 'רשתות', items: [
    { label: 'אינסטגרם', sub: '@dvir.ai', href: 'https://www.instagram.com/dvir.ai/', Icon: Instagram, color: '#e1306c', handle: true },
    { label: 'אינסטגרם', sub: '@dvir_ai', href: 'https://www.instagram.com/dvir_ai/', Icon: Instagram, color: '#e1306c', handle: true },
    { label: 'יוטיוב', sub: 'דביר ExplAIn · מדריכים בעברית', href: 'https://www.youtube.com/@dvirai', Icon: Youtube, color: '#ff0033' },
    { label: 'לינקדאין', sub: 'דביר ביטון', href: 'https://www.linkedin.com/in/dvir-biton-0a62b6240', Icon: Linkedin, color: '#0a66c2' },
    { label: 'פייסבוק', sub: 'Dvir Biton', href: 'https://www.facebook.com/dvir770/', Icon: Facebook, color: '#1877f2' },
  ] },
  { title: 'שמעו אותי', items: [
    { label: 'פודקאסט "פשוט AI"', sub: 'פרק 157 איתי: דפדפני בינה מלאכותית', href: 'https://castbox.fm/channel/%D7%A4%D7%A9%D7%95%D7%98-AI-id5367984', Icon: Mic, color: '#a78bfa' },
  ] },
];

/** "About the creator" — links and contact (WhatsApp + call). */
function DvirSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="דביר ביטון · ExplAIn">
      <div className="space-y-4 text-center">
        <ExplainMark className="text-4xl" />
        <p className="text-sm" style={{ color: 'var(--cream-muted)' }}>מרצה, מדריך ויועץ לבינה מלאכותית — לומדים AI בגובה האוזניים ובכיף.<br />בניתי את בונה גוף כאפליקציה חינמית לכל מי שרוצה להתאמן נכון.</p>
        <div className="grid grid-cols-2 gap-2">
          <a className="btn btn-primary !min-h-[52px]" href={`https://wa.me/${PHONE}?text=${encodeURIComponent(WA_TEXT)}`} target="_blank" rel="noreferrer"><MessageCircle size={20} /> וואטסאפ</a>
          <a className="btn btn-ghost !min-h-[52px]" href={`tel:+${PHONE}`}><Phone size={20} /> התקשר</a>
        </div>
        {LINK_GROUPS.map((g) => (
          <section key={g.title} className="text-right space-y-2">
            <h3 className="text-sm font-extrabold muted">{g.title}</h3>
            <ul className="space-y-2">
              {g.items.map(({ label, sub, href, Icon, color, handle }) => (
                <li key={href}>
                  <a className="card flex items-center gap-3 p-3 min-h-[56px]" href={href} target="_blank" rel="noreferrer">
                    <span className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: `${color}22`, color }}><Icon size={22} /></span>
                    <span className="flex-1 min-w-0"><b>{label}</b><br /><span className={`text-xs muted ${handle ? 'ltr' : ''}`}>{sub}</span></span>
                    <span className="muted" aria-hidden>←</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

export function Credits() {
  const [dvir, setDvir] = useState(false);
  return (
    <footer className="pt-6 pb-2 text-center select-none" aria-label="קרדיטים">
      <div className="flex items-center justify-center gap-4">
        <button className="flex flex-col items-center rounded-xl px-2 py-1 min-h-[44px]" onClick={() => setDvir(true)} aria-label="דביר ביטון — קישורים ויצירת קשר">
          <ExplainMark className="text-2xl leading-none" />
          <span className="text-[11px] font-bold leading-none mt-1.5" style={{ color: 'var(--cream-muted)' }}>דביר ביטון</span>
        </button>
        <span className="text-lg" style={{ color: 'var(--cream)' }} aria-hidden>✕</span>
        <a className="flex flex-col items-center rounded-xl px-2 py-1 min-h-[44px]" style={{ color: 'var(--cream)' }} href={NAIM_URL} target="_blank" rel="noreferrer" aria-label="לאתר של רשת סטודיו נעים">
          <NaimCat className="h-9 w-auto" />
          <span className="text-[11px] font-bold leading-none mt-1 tracking-wide">סטודיו נעים</span>
        </a>
      </div>
      <p className="text-xs mt-3 leading-relaxed" style={{ color: 'var(--cream-muted)' }}>
        האפליקציה נוצרה ע״י <button className="font-bold underline underline-offset-2" style={{ color: 'var(--cream)' }} onClick={() => setDvir(true)}>דביר ביטון</button> – <span className="ltr">explain.ai</span><br />
        בשיתוף פעולה עם <a className="font-bold underline underline-offset-2" style={{ color: 'var(--cream)' }} href={NAIM_URL} target="_blank" rel="noreferrer">רשת סטודיו נעים</a>
      </p>
      <button className="btn btn-ghost !min-h-[44px] mt-3 text-sm" onClick={() => setDvir(true)}><MessageCircle size={16} /> צור קשר עם דביר</button>
      <DvirSheet open={dvir} onClose={() => setDvir(false)} />
    </footer>
  );
}
