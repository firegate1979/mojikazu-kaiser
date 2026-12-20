import {foundationModes, type FoundationDomain, type FoundationMode} from './foundation';

export const foundationDomains = ['numbers','kana'] as const;
export type FoundationRevisions = Partial<Record<FoundationDomain,number>>;
export type FoundationCommands = Partial<Record<FoundationDomain,{mode:FoundationMode;revision:number}>>;

export function readFoundationRevisions(v:unknown): FoundationRevisions {
  const source = v as FoundationRevisions|null|undefined;
  return Object.fromEntries(foundationDomains.flatMap(domain => {
    const n = source?.[domain];
    return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? [[domain,n]] : [];
  }));
}

export function readFoundationCommands(v:unknown): FoundationCommands {
  const source = v as FoundationCommands|null|undefined;
  return Object.fromEntries(foundationDomains.flatMap(domain => {
    const c = source?.[domain];
    return c && foundationModes.includes(c.mode) && Number.isSafeInteger(c.revision) && c.revision > 0 ? [[domain,c]] : [];
  }));
}
