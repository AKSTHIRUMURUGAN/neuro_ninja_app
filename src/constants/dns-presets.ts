export interface DnsPreset {
  id: string;
  rank: number;
  name: string;
  badge: string;
  primaryIp: string;
  secondaryIp: string;
  dotHostname: string;
  blocks: string;
  recommended?: boolean;
}

/**
 * Top 10 proven public DNS safety resolvers (no manual blocklist maintenance required).
 */
export const TOP_10_DNS_PRESETS: DnsPreset[] = [
  {
    id: 'adguard_family',
    rank: 1,
    name: 'AdGuard DNS Family',
    badge: 'RECOMMENDED',
    primaryIp: '94.140.14.15',
    secondaryIp: '94.140.15.16',
    dotHostname: 'family.adguard-dns.com',
    blocks: 'Adult sites, SafeSearch, YouTube Restricted Mode, ads & trackers',
    recommended: true,
  },
  {
    id: 'adguard_default',
    rank: 2,
    name: 'AdGuard DNS Standard',
    badge: 'AD & MALWARE',
    primaryIp: '94.140.14.14',
    secondaryIp: '94.140.15.15',
    dotHostname: 'dns.adguard-dns.com',
    blocks: 'Ads, trackers, malware & phishing (no adult filter)',
  },
  {
    id: 'cloudflare_family',
    rank: 3,
    name: 'Cloudflare Family',
    badge: 'FASTEST',
    primaryIp: '1.1.1.3',
    secondaryIp: '1.0.0.3',
    dotHostname: 'family.cloudflare-dns.com',
    blocks: 'Adult content, malware & phishing',
  },
  {
    id: 'cleanbrowsing_family',
    rank: 4,
    name: 'CleanBrowsing Family',
    badge: 'STRICT KIDS',
    primaryIp: '185.228.168.168',
    secondaryIp: '185.228.169.168',
    dotHostname: 'family-filter-dns.cleanbrowsing.org',
    blocks: 'Strict adult filter, SafeSearch & mixed-content proxies',
  },
  {
    id: 'cleanbrowsing_adult',
    rank: 5,
    name: 'CleanBrowsing Adult',
    badge: 'ADULT FILTER',
    primaryIp: '185.228.168.10',
    secondaryIp: '185.228.169.10',
    dotHostname: 'adult-filter-dns.cleanbrowsing.org',
    blocks: 'Explicit adult domains & malicious sites',
  },
  {
    id: 'opendns_family',
    rank: 6,
    name: 'OpenDNS FamilyShield',
    badge: 'CISCO',
    primaryIp: '208.67.222.123',
    secondaryIp: '208.67.220.123',
    dotHostname: 'familyshield.opendns.com',
    blocks: 'Pre-configured adult, proxy & phishing blocklist',
  },
  {
    id: 'quad9',
    rank: 7,
    name: 'Quad9 Threat Block',
    badge: 'SECURITY',
    primaryIp: '9.9.9.9',
    secondaryIp: '149.112.112.112',
    dotHostname: 'dns.quad9.net',
    blocks: 'Malware, ransomware, C2 & phishing threat intel',
  },
  {
    id: 'controld_family',
    rank: 8,
    name: 'Control D Family',
    badge: 'ALL-IN-ONE',
    primaryIp: '76.76.2.4',
    secondaryIp: '76.76.10.4',
    dotHostname: 'family.freedns.controld.com',
    blocks: 'Adult, malware, ads & trackers',
  },
  {
    id: 'mullvad_adblock',
    rank: 9,
    name: 'Mullvad Adblock',
    badge: 'PRIVACY',
    primaryIp: '194.242.2.3',
    secondaryIp: '194.242.2.3',
    dotHostname: 'adblock.dns.mullvad.net',
    blocks: 'Privacy-first ad, tracker & malware blocking',
  },
  {
    id: 'dns0_kids',
    rank: 10,
    name: 'DNS0.eu Kids',
    badge: 'CHILD SAFE',
    primaryIp: '193.110.81.9',
    secondaryIp: '185.253.5.9',
    dotHostname: 'kids.dns0.eu',
    blocks: 'Child-safe, anti-phishing & malware filtering',
  },
];
