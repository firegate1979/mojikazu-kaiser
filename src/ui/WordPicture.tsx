import type {kotobaWords} from '../learning/kotobaTopics';

type Word=(typeof kotobaWords)[number][0] | 'くつ';
const eye=<circle cx="0" cy="0" r="2.4" fill="#422b28" stroke="none"/>;
const eyes=(y:number)=><>{[36,60].map(x=><g key={x} transform={`translate(${x} ${y})`}>{eye}</g>)}</>;
const pictures:Record<Word,React.ReactNode>={
  'いぬ':<>
    <path d="M32 25Q19 13 13 29l-4 22q3 14 18 4m37-30q13-12 19 4l4 22q-3 14-18 4" fill="#ae714a"/>
    <path d="M23 43c0-27 50-27 50 0v12c0 28-50 28-50 0Z" fill="#ecc18c"/>
    <path d="M49 22c16 0 24 12 24 24q-24 5-24-24Z" fill="#b9845a" stroke="none"/>
    <ellipse cx="48" cy="61" rx="16" ry="11" fill="#fff1cd" stroke="none"/>
    {eyes(47)}<path d="m44 56 4 4 4-4Z" fill="#513331"/><path d="M44 66q4 4 8 0" fill="none"/>
  </>,
  'いす':<>
    <path d="M29 47V18q0-5 5-5h24q5 0 5 5v30M31 56l-5 21m35-21 5 21m-25-20v14m12-14v14" fill="#efae64" strokeWidth="5"/>
    <path d="M33 21h26v22H33Z" fill="#ffce7d"/>
    <path d="m20 49 12-8h30l13 8-2 9H23Z" fill="#f7b96b"/>
    <path d="M24 50h48" fill="none"/>
  </>,
  'いし':<>
    <path d="m14 58 8-24 20-17 24 4 17 21 1 21-20 12-31-2Z" fill="#a6afbf"/>
    <path d="m22 34 19 5 25-18m-25 18 4 23 19 13m-19-13-31-4m31 4 38-20" fill="none" stroke="#65768c"/>
    <path d="m23 46 8-10m26-3 9-5" stroke="#e3eaf1"/>
  </>,
  'かさ':<>
    <path d="M48 14v51q0 14 9 14 7 0 7-8" fill="none" strokeWidth="5"/>
    <path d="M9 48Q14 20 48 20t39 28q-14-11-26 0-13-11-26 0-12-11-26 0Z" fill="#f4867d"/>
    <path d="M35 47q0-23 13-27 13 4 13 27-13-10-26 0Z" fill="#ffc06b"/>
  </>,
  'かめ':<>
    <path d="M6 56 17 49l5 12-12 2m17-2-2 13h10l5-12m16 0 4 12h10l-4-13M63 49q5-18 16-18 11 0 11 10 0 12-17 12l-5 10" fill="#96d4a1"/>
    <path d="M16 59C17 24 67 18 75 57q-27 14-59 2Z" fill="#5baa89"/>
    <path d="M29 61 32 43l15-7 13 8 6 16m-34-17-7-5m35 6 8-5" fill="none" stroke="#35695e"/>
    <g transform="translate(81 39)">{eye}</g>
  </>,
  'かに':<>
    <path d="m29 55-16 4-5 9m22-7-10 7-3 8m50-21 16 4 5 9m-22-7 10 7 3 8M29 48l-13-8m51 8 13-8" fill="none" strokeWidth="4"/>
    <path d="M19 45C4 43 2 27 10 21l7 9 6-10c12 3 13 19-4 25Zm58 0c15-2 17-18 9-24l-7 9-6-10c-12 3-13 19 4 25Z" fill="#f47b68"/>
    <path d="M28 54c0-19 40-19 40 0 0 20-40 20-40 0Z" fill="#ff9c80"/>
    <path d="M39 44v-9m18 9v-9" fill="none"/><circle cx="39" cy="34" r="5.5" fill="#fff8df"/><circle cx="57" cy="34" r="5.5" fill="#fff8df"/>
    <g transform="translate(39 34)">{eye}</g><g transform="translate(57 34)">{eye}</g><path d="M43 55q5 6 10 0" fill="none"/>
  </>,
  'くま':<>
    <circle cx="23" cy="29" r="12" fill="#b47751"/><circle cx="73" cy="29" r="12" fill="#b47751"/>
    <path d="M16 50c0-35 64-35 64 0 0 37-64 37-64 0Z" fill="#b47751"/>
    <ellipse cx="48" cy="62" rx="18" ry="13" fill="#f2c38c" stroke="none"/>
    {eyes(47)}<path d="m43 56 5 5 5-5Z" fill="#512e28"/><path d="M43 66q5 5 10 0" fill="none"/>
  </>,
  'ねこ':<>
    <path d="M18 48V18l21 13h18l21-13v30c0 34-60 34-60 0Z" fill="#f4be72"/>
    <path d="m23 26 11 8-11 7m50-15-11 8 11 7" fill="#ef9d98" stroke="none"/>
    {eyes(48)}<path d="m44 54 4 4 4-4Zm4 4q-2 7-8 4m8-4q2 7 8 4M14 54l14 3m-13 6 13-2m54-7-14 3m13 6-13-2" fill="none"/>
  </>,
  'つき':<>
    <path d="M64 15a32 32 0 1 0 13 49C52 69 35 37 64 15Z" fill="#ffd568"/>
    <path d="M22 52q4 13 16 17" stroke="#fff1aa" strokeWidth="4" fill="none"/>
    <path d="m76 23 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#ffe79b"/>
  </>,
  'きつね':<>
    <path d="m13 17 26 13h18l26-13-5 31-30 28-30-28Z" fill="#ec9557"/>
    <path d="m20 25 15 10-11 9m52-19-15 10 11 9" fill="#f6c0a0" stroke="none"/>
    <path d="M18 49q14-6 30 13 16-19 30-13L48 76Z" fill="#fff2d0" stroke="none"/>
    {eyes(47)}<path d="m43 62 5 5 5-5Z" fill="#673f32"/>
  </>,
  'さかな':<>
    <path d="m64 45 21-15v33L64 51" fill="#70c1cb"/>
    <path d="M9 47c10-21 42-27 62 0-20 27-52 21-62 0Z" fill="#8cdbdc"/>
    <path d="M35 31q10-16 23 5m-25 1q9 10 0 20m11-12 13 6-12 4" fill="none" stroke="#376b74"/>
    <g transform="translate(23 43)">{eye}</g>
  </>,
  'くるま':<>
    <path d="M11 53q0-8 10-11l12-16h29l14 17q11 2 11 11v11H11Z" fill="#ef7d70"/>
    <path d="m29 42 9-12h20l10 12Z" fill="#c6e7ed"/>
    <path d="M49 31v11m27 8h8" fill="none"/>
    <circle cx="27" cy="65" r="9" fill="#4a4551"/><circle cx="71" cy="65" r="9" fill="#4a4551"/>
    <path d="M26 65h2m42 0h2" stroke="#fff2d7"/>
  </>,
  'くつ':<>
    <path d="M28 24h27l2 22 23 9q7 5 5 12H13V55l11-10Z" fill="#8ab9df"/>
    <path d="M13 66h72v7H13Z" fill="#fae5ba"/><path d="M33 39h18m-20 7h21m-25 7h22" stroke="#fff4d1"/>
  </>,
};

export function WordPicture({word}:{word:Word}) {
  return <svg className="word-picture" data-word-picture={word} viewBox="0 0 96 88" aria-hidden="true"
    stroke="#574034" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="48" cy="77" rx="32" ry="5" fill="#213d59" opacity=".12" stroke="none"/>
    {pictures[word]}
  </svg>;
}
