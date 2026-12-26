/** Menünün altı: sorun bildir, destek, gizlilik. */
import { useEffect, useState } from 'react';
import { platformLabel, reportMail } from './report';
import { lang, tr } from './text';

export interface Help {
  version: string;
  /** Telefon paketi; web'de null. */
  shell: 'ios' | 'android' | null;
}
/** Pakette sayfalar yok sayılıyor: sitedekiler açılıyor, metin mağaza güncellemesi beklemeden değişebilsin. */
const SITE = 'https://catikur.github.io/qwen_game1/lite/';

type AgentData = { getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string }> };

export function HelpLinks({ help, account }: { help: Help; account: string | null }) {
  const [platformVersion, setVersion] = useState<string>();
  useEffect(() => {
    const { userAgentData } = navigator as { userAgentData?: AgentData };
    userAgentData?.getHighEntropyValues?.(['platformVersion']).then((found) => setVersion(found.platformVersion)).catch(() => undefined);
  }, []);
  const { userAgent = '', maxTouchPoints: touchPoints = 0 } = globalThis.navigator ?? {};
  const page = (name: string): string => `${help.shell ? SITE : ''}${name}.html#${lang()}`;
  return (
    <nav className="links">
      <a href={reportMail({ version: help.version, platform: platformLabel(userAgent, help.shell, { touchPoints, platformVersion }), account, lang: lang() })}>{tr.report.open}</a>
      <a href={page('support')} target="_blank" rel="noopener">{tr.support}</a>
      <a href={page('privacy')} target="_blank" rel="noopener">{tr.privacy}</a>
    </nav>
  );
}
