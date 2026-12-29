import {act} from 'react';

export function enterGateDigits(host:HTMLElement, value:number|string) {
  for(const digit of String(value)) {
    const key=[...host.querySelectorAll<HTMLButtonElement>('.gate-keys button')]
      .find(button=>button.textContent===digit);
    if(!key)throw Error('Missing keypad digit '+digit);
    act(()=>key.click());
  }
}
