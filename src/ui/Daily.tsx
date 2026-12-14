import { useEffect, useRef, useState } from 'react';

export function EyeBreak({ next }: { next: () => void }) {
  const [seconds, setSeconds] = useState(10);
  const callback = useRef(next);
  const finished = useRef(false);
  callback.current = next;
  const done = () => {
    if (finished.current) return;
    finished.current = true;
    callback.current();
  };
  useEffect(() => {
    const end = Date.now() + 10000;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 200);
    const finish = setTimeout(done, 10000);
    return () => { clearInterval(timer); clearTimeout(finish); };
  }, []);
  return <section className="eye-break" data-screen="break">
    <h1>🌟 ひとやすみ</h1>

    <div className="break-count" role="timer" aria-label="のこり びょう">{seconds}</div>
    <button className="utility" type="button" onClick={done}>⏭️</button>
  </section>;
}
