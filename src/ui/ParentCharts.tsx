import type {
  DashboardCounts, DashboardDay, DashboardDomain, DashboardLane, DashboardMilestone, ParentDashboard,
} from '../learning/parentDashboardV101';

export const laneLabel:Record<DashboardLane,string>={auto:'自動',fixed:'固定',focus:'重点練習'};
export const shortDay=(date:string)=>Number(date.slice(5,7))+'/'+Number(date.slice(8,10));
const percent=(rate:number)=>Math.round(100*rate)+'%';
const ratio=(c:DashboardCounts)=>c.i+' / '+c.n;

export function Results({counts:c}:{counts:DashboardCounts}) {
  return <>
    <dl className="pd-results">
      <div><dt>自力初回</dt><dd>{c.n ? ratio(c) : '—'}</dd></div>
      <div><dt>別題で自力</dt><dd>{c.n ? c.t+'問' : '—'}</dd></div>
      <div><dt>手がかりと</dt><dd>{c.n ? c.s+'問' : '—'}</dd></div>
    </dl>
    {!!(c.p || c.u || c.unknown) && <p className="pd-note">
      {[c.p && '練習のみ '+c.p+'問（率の対象外）', c.u && '未解決 '+c.u+'問（率の対象外）',
        c.unknown && '提示Lv不明 '+c.unknown+'問（Lv別集計の対象外）'].filter(Boolean).join(' ・ ')}
    </p>}
  </>;
}

/** Only adjacent measured observations form an edge. The grid is context,
 * never a value. Keep all labels as text and repeat the data in HTML. */
export function DomainRadar({domains}:{domains:DashboardDomain[]}) {
  const point=(index:number,scale:number)=>{
    const angle=index*Math.PI/4-Math.PI/2;
    return {x:168+Math.cos(angle)*85*scale,y:128+Math.sin(angle)*85*scale};
  };
  const ring=(r:number)=>domains.map((_,i)=>{
    const {x,y}=point(i,r);
    return x+','+y;
  }).join(' ');
  const dots=domains.map((d,i)=>d.rate===null ? null : point(i,d.rate));
  const label=domains.map(d=>d.label+' '+(d.rate===null?'観察中':percent(d.rate))).join('、');
  return <section className="pd-panel pd-radar">
    <h2>8つの領域</h2>
    <p className="pd-note">最初から自分で解けた割合です。記録が少ないところは点を置きません。</p>
    <div className="pd-radar-body">
      <svg data-parent-radar="" viewBox="0 0 336 256" role="img" aria-label={'領域ごとの自力初回率：'+label}>
        {[1,.75,.5,.25].map(r=><polygon key={r} points={ring(r)} className="pd-ring"/>)}
        {domains.map(({id,label,rate},i)=>{
          const edge=point(i,1);
          const topBottom=i%4===0;
          const {x,y}=point(i,topBottom?1.26:1.12);
          const lines=topBottom || label.length<=4 ? [label] : [label.slice(0,3),label.slice(3)];
          return <g key={id} className="pd-axis" data-observed={rate!==null}>
            <line x1="168" y1="128" x2={edge.x} y2={edge.y}/>
            <text x={x} y={y-3-(lines.length-1)*7} textAnchor={topBottom?'middle':x>168?'start':'end'}>
              {lines.map((text,k)=><tspan key={k} x={x} dy={k?14:0}>{text}</tspan>)}
              <tspan x={x} dy="15" fontWeight="800">{rate===null?'—':percent(rate)}</tspan>
            </text>
          </g>;
        })}
        {dots.map((p,i)=>{
          const next=dots[(i+1)%dots.length];
          return p && next && <line key={i} data-observation-link="" x1={p.x} y1={p.y} x2={next.x} y2={next.y}/>;
        })}
        {dots.map((p,i)=>p && <circle key={i} data-observation-point="" cx={p.x} cy={p.y} r="4.5"/>)}
      </svg>
      <table className="pd-domain-table" aria-label="領域別の自力初回率と観察できた種類">
        <tbody>{domains.map(d=><tr key={d.id}>
          <th scope="row">{d.label}</th>
          <td>{d.rate===null ? <span className="pd-note">観察中</span> :
            <div className="pd-bar"><span style={{width:percent(d.rate)}}/></div>}
            <small>観察 {d.observed}/{d.skills.length}種{d.level && ' · Lv'+d.level+'中心'}</small>
          </td>
          <td>{d.rate===null?'—':percent(d.rate)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <details>
      <summary>計算のしかたと問題ごとの内訳</summary>
      <p className="pd-note">同じ出題条件で5問以上ある種類ごとに、自力初回数を「自力初回＋別題で自力＋手がかりと」の合計で割ります。代表のLv・出し方での割合を、種類ごとに同じ重みで平均します。領域の広さは総合点ではありません。</p>
      {domains.some(d=>d.observed) ? domains.filter(d=>d.observed>0).map(d=>
        <div key={d.id} className="pd-breakdown"><h3>{d.label}</h3>
          {d.skills.map(({kind,label,representative:cell})=>cell && cell.counts.n>=5 &&
            <p key={kind}>{label} · Lv{cell.level}{cell.mode && cell.mode!==label && ' · '+cell.mode}　自力初回 {ratio(cell.counts)}</p>)}
        </div>
      ) : <p>記録がたまると、ここに内訳が出ます。</p>}
    </details>
  </section>;
}

// The two scales share one local calendar. A low n is visible as a count
// only. Missing, practice-only and incomplete days all interrupt the line.
function DailyPlot({days}:{days:DashboardDay[]}) {
  const plotStart=49;
  const plotWidth=279;
  const step=plotWidth/days.length;
  const center=(i:number)=>plotStart+(i+.5)*step;
  const peak=Math.max(1,...days.map(d=>d.plays??0));
  const points=days.map(({counts,status},i)=>
    status==='covered' && counts && counts.n>=5 && counts.rate!==null
      ? {x:center(i),y:179-counts.rate*54} : null);
  return <svg viewBox="0 0 344 212" className="pd-daily" role="img"
    aria-label="上段は完了プレイ、下段は自力初回率。日付ごとの数は下の表で確認できます。">
    <text x="1" y="14">完了プレイ（回）</text>
    <text x="1" y="108">自力初回率</text>
    {[36,84,125,179].map((y,i)=><g key={y}>
      <text textAnchor="end" x={plotStart-4} y={y+4}>{[peak,0,'100%',0][i]}</text>
      <path d={`M${plotStart} ${y}h${plotWidth}`} stroke="#395170"/>
    </g>)}
    {days.map((d,i)=>{
      const x=center(i), h=(d.plays??0)*48/peak;
      return <g key={d.day} data-day={d.day} data-coverage={d.status}>
        {d.plays!==null && <rect x={x-step*.29} y={84-Math.max(2,h)} rx="3" width={step*.58} height={Math.max(2,h)}/>}
        {d.plays!==null && d.plays>0 && d.plays<100 &&
          <text textAnchor="middle" x={x} y={78-h}>{d.plays}</text>}
        {d.counts && d.counts.n>0 && d.counts.n<5 &&
          <text textAnchor="middle" x={x} y="158" fontSize="11">{d.counts.n}問</text>}
        {(i===0 || i===days.length-1 || i===Math.floor(days.length/2)) &&
          <text textAnchor="middle" x={x} y="204">{shortDay(d.day)}</text>}
      </g>;
    })}
    {points.map((p,i)=>{
      const next=points[i+1];
      return p && next && <line key={i} data-trend-link="" x1={p.x} y1={p.y} x2={next.x} y2={next.y}/>;
    })}
    {points.map((p,i)=>p && <circle key={i} data-trend-point="" cx={p.x} cy={p.y} r="4"/>)}
  </svg>;
}

export function Growth({data}:{data:ParentDashboard}) {
  const {days,plays,practice,totals,period,lane}=data;
  return <section className="pd-panel" data-parent-growth="">
    <div className="pd-row">
      <h2>学びのリズム</h2>
      <span className="pd-tag">{period}日間</span>
    </div>
    {plays!==null && <p className="pd-note">完了プレイ <b>{plays}回</b>{practice!==null && <>　専用練習 <b>{practice}問</b></>}</p>}
    <h3>{laneLabel[lane]}の問題</h3>
    <Results counts={totals}/>
    <DailyPlot days={days}/>
    <p className="pd-note">棒の短い横線は0回、空欄は記録なし。5問未満の日は割合の代わりに問題数だけを示します。</p>
    {days.some(d=>d.criteriaChanged) && <p className="pd-note">見る課題が変わりました。問題の種類や難しさでも割合は変わります。</p>}
    <details>
      <summary>日付ごとの記録を見る</summary>
      <p className="pd-note">完了プレイと専用練習はすべての出題方法の合計です。自力初回は{laneLabel[lane]}の問題のみ。練習のみの問題を割合から除きます。</p>
      <table className="pd-dates">
        <thead><tr><th scope="col">日付</th><th scope="col">完了</th><th scope="col">専用<br/>練習</th>
          <th scope="col">自力<br/>初回</th><th scope="col">別題</th><th scope="col">支援</th></tr></thead>
        <tbody>{days.map(({day,counts:c,plays,practice,status})=><tr key={day}>
          <th scope="row"><time dateTime={day}>{shortDay(day)}</time>{status==='partial'?'※':''}</th>
          {status==='unknown' ? <td colSpan={5}>記録なし</td> : <>
            <td>{plays===null?'—':plays+'回'}</td>
            <td>{practice===null?'—':practice+'問'}</td>
            <td>{c?.n?ratio(c):'—'}</td>
            <td>{c?.n?c.t:'—'}</td><td>{c?.n?c.s:'—'}</td>
          </>}
        </tr>)}</tbody>
      </table>
      {days.some(d=>d.status==='partial') && <p className="pd-note">※ その日の一部だけが残っています。</p>}
    </details>
  </section>;
}

export function Rhythm({data}:{data:ParentDashboard}) {
  const r=data.rhythm;
  if (!r) return null;
  return <section className="pd-panel">
    <h2>これまでに遊んだ日</h2>
    <p className="pd-note">学習した日 <b>{r.activeDays}日</b>　練習だけの日 <b>{r.practiceDays}日</b></p>
    {!!r.streak && <p>{r.throughYesterday?'昨日':'今日'}まで、{r.streak}日続けて遊びました。</p>}
    <p className="pd-note">評価の対象になる問題を終えた日を数えます。{r.limited?'残っている範囲の記録です。':'記録を始める前の日は含みません。'}</p>
  </section>;
}

export function Milestones({entries}:{entries:DashboardMilestone[]}) {
  const grouped=new Map<string,string[]>();
  for(const {day,label} of entries) {
    const labels=grouped.get(day)??[];
    if(!labels.includes(label)) labels.push(label);
    grouped.set(day,labels);
  }
  return <section className="pd-panel" data-parent-milestones="">
    <h2>できた日のメモ</h2>
    {grouped.size===0 && <p className="pd-note">初めて自分で解けた問題や、新しい世界をここに残します。</p>}
    <dl className="pd-milestones">{Array.from(grouped.keys()).sort().reverse().map(day=>
      <div key={day}><dt><time dateTime={day}>{shortDay(day)}</time></dt>
        {grouped.get(day)?.map(label=><dd key={label}>{label}</dd>)}
      </div>
    )}</dl>
  </section>;
}

export function JourneySummary({data,settings}:{data:ParentDashboard;settings:()=>void}) {
  return <section className="pd-panel" data-parent-worlds="">
    <h2>冒険の記録</h2>
    {data.worlds.map(world=>{
      const night=world.tour==='night';
      const stamp=night?'☾':'★';
      const legacy=world.stops.filter(s=>s.historic);
      return <section key={world.tour} data-parent-world={world.tour}>
        <div className="pd-row">
          <h3>{night?'夜のほしぞらごう':'昼の本線'}</h3>
          <strong>印 {world.count} / {world.total}</strong>
        </div>
        <ol className="pd-route">
          {world.stops.map(({kind,historic,label},i)=>
            <li key={i} data-stop={kind} aria-label={(i+1)+'番 '+(kind==='cloud'?'未開通':label+' '+(historic?'以前の印':kind==='frontier'?'次の世界':'完走'))}>
              <span aria-hidden="true">{historic?'◇':kind==='cloud'?'？':kind==='frontier'?'◎':stamp}</span>
            </li>)}
        </ol>
        <p className="pd-note">{world.pending?'扉の確認待ち':world.current?'今の続き':'全区間を完走'}
          {world.current && <>　<b>{world.current}</b></>}</p>
        {legacy.length>0 && <p className="pd-note">◇ 以前の印（日付なし）：{legacy.map(s=>s.label).join('、')}</p>}
        <details>
          <summary>開通した世界</summary>
          {world.stops.filter(s=>s.kind!=='cloud').map(({kind,historic,label},i)=>
            <p key={i}>{label}　{historic?'以前の印':kind==='cleared'?'完走':'次の世界'}</p>)}
        </details>
      </section>;
    })}
    {data.worlds.length===1 && <section data-parent-world="night" data-locked="">
      <div className="pd-row"><h3>夜のほしぞらごう</h3><strong>未開通</strong></div>
      <ol className="pd-route" aria-hidden="true">{data.worlds[0].stops.map((_,i)=>
        <li key={i} data-stop="cloud">？</li>)}</ol>
      <p className="pd-note">昼の旅を終えて特別切符を受け取ると開通します。</p>
    </section>}
    {!data.worlds.length && <p className="pd-note">冒険の記録を確認できません。</p>}
    <button type="button" className="pd-button" onClick={settings}>世界の見学・次回の指定へ</button>
  </section>;
}
