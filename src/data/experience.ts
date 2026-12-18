import codeNinjasIcon from '../assets/experience/code-ninjas.svg'
import geotabIcon from '../assets/experience/geotab.svg'
import sunLifeIcon from '../assets/experience/sun-life.svg'
import youngEngineersIcon from '../assets/experience/young-engineers.svg'
import { experienceEntries, type RoleId } from './experienceEntries'
import type { CardItem } from './types'

const icons: Record<RoleId, string> = {
  geotab: geotabIcon,
  'sun-life': sunLifeIcon,
  'code-ninjas': codeNinjasIcon,
  'young-engineers': youngEngineersIcon,
}

export const experience: CardItem[] = experienceEntries.map((role) => ({
  id: role.id,
  title: role.role,
  summary: `${role.company} · ${role.time}`,
  visual: { type: 'image', src: icons[role.id] },
  detail: {
    kicker: `EXPERIENCE · ${role.time.toUpperCase()}`,
    title: role.role,
    subtitle: role.company,
    bullets: role.bullets,
    tags: role.tags,
    link: { label: `Visit ${role.company}`, href: role.url },
  },
}))
