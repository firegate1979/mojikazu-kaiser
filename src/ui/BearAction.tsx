export function BearAction({eating}:{eating:boolean}) {
  return <svg viewBox="0 0 160 106" aria-hidden="true">
    {!eating&&<path d="M18 89q41-18 89-3l13 11H18z" fill="#9edbf5" stroke="#537caa" strokeWidth="3"/>}
    <g fill="#ab664a" stroke="#70422f" strokeWidth="2.5">
      <circle cx="42" cy="29" r="16"/><circle cx="102" cy="29" r="16"/>
      <path d="M31 63c0-28 15-40 42-40 26 0 42 15 42 42 0 20-20 29-42 29-23 0-42-11-42-31Z"/>
    </g>
    <ellipse cx="73" cy="72" rx="23" ry="16" fill="#ffcf9c"/>
    <path d="M67 63q6-5 12 0l-6 6z" fill="#52302d"/>
    {eating?<g fill="#3a2631"><circle cx="55" cy="53" r="3.5"/><circle cx="90" cy="53" r="3.5"/><ellipse cx="76" cy="77" rx="10" ry="7"/></g>:
      <path d="M48 54q7 7 14 0m21 0q7 7 14 0m-27 21q3 3 6 0" fill="none" stroke="#452c32" strokeWidth="3.5" strokeLinecap="round"/>}
    {eating?<g>
      <path d="M105 72q-5-17 2-23" fill="none" stroke="#71352b" strokeWidth="4"/>
      <path d="M108 63q2-15 18-11-2 11-18 11Z" fill="#398650"/>
      <path d="M106 66q21-14 27 7 3 17-14 25-10 4-18-2-16 4-18-16l2-4 6 2 3-6 7 1 1-7Z" fill="#f25454" stroke="#a5373e" strokeWidth="2.5"/>
      <path d="m79 58-5-5m23 7 5-6m-22 34-6 4" fill="none" stroke="#ac5541" strokeWidth="3" strokeLinecap="round"/>
    </g>:<path d="M118 15h15l-14 14h15m4-23h12l-12 12h12" fill="none" stroke="#346d9d" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>}
  </svg>;
}
