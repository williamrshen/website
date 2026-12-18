import communalCatalogueIcon from '../assets/projects/communal-catalogue.svg'
import competitiveProgrammingIcon from '../assets/projects/competitive-programming.svg'
import gardenPortfolioIcon from '../assets/projects/garden-portfolio.svg'
import gendentifyIcon from '../assets/projects/gendentify.svg'
import snowballisticIcon from '../assets/projects/snowballistic.svg'
import youtubeIcon from '../assets/projects/youtube.svg'
import { projectEntries, type ProjectId } from './projectEntries'
import type { CardItem } from './types'

const icons: Record<ProjectId, string> = {
  'garden-portfolio': gardenPortfolioIcon,
  'communal-catalogue': communalCatalogueIcon,
  snowballistic: snowballisticIcon,
  'competitive-programming': competitiveProgrammingIcon,
  gendentify: gendentifyIcon,
  youtube: youtubeIcon,
}

export const projects: CardItem[] = projectEntries.map((project) => ({
  id: project.id,
  title: project.name,
  summary: project.summary,
  visual: { type: 'image', src: icons[project.id] },
  detail: {
    kicker: `PROJECT · ${project.time.toUpperCase()}`,
    title: project.name,
    subtitle: project.summary,
    bullets: project.bullets,
    tags: project.tags,
    link: project.link,
  },
}))
