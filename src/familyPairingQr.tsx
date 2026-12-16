import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** Encodes the short pairing code locally; no URL, analytics or QR service. */
export function PairingQr({code}:{code:string}) {
  const svg=useMemo(()=>{
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return null;
    const qr=qrcode(1,'M');
    qr.addData(code,'Alphanumeric');
    qr.make();
    const size=qr.getModuleCount();let path='';
    for(let row=0;row<size;row++) for(let col=0;col<size;col++) {
      if(qr.isDark(row,col)) path+='M'+(col+4)+' '+(row+4)+'h1v1h-1z';
    }
    return {path,size:size+8};
  },[code]);
  if (!svg) return null;
  return <svg aria-label="保護者アプリで読み取るペアリングQRコード" role="img"
    viewBox={`0 0 ${svg.size} ${svg.size}`} width={136} height={136} shapeRendering="crispEdges">
    <rect fill="white" width={svg.size} height={svg.size}/>
    <path fill="black" d={svg.path}/>
  </svg>;
}
