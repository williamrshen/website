import type { CardItem } from './types.ts'

type Role = {
  id: string
  role: string
  company: string
  time: string
  url: string
  bullets: string[]
  tags: string[]
}

// Most recent first. The first three are shown before expanding.
const roles: Role[] = [
  {
    id: 'geotab',
    role: 'Software Development Intern',
    company: 'Geotab',
    time: 'Summer + Fall 2026',
    url: 'https://www.geotab.com/',
    bullets: [
      'Designed a versioned message envelope and JSON serializer for a GKE ETL pipeline, migrating typed bus records off an in-memory bus across 4 clusters and cutting deploy time by 75%',
      'Led the MyGeotab API Reference migration from XML to code-generated JSON, verifying parity across 500+ objects and methods and filtering out private/alpha APIs',
      'Built the Vodafone "Report as Stolen" UI, moved PIN generation to the backend, and automated annual fleet renewals via a background worker and Entity Framework migration (~$135K+/yr saved)',
      'Integrated MyGeotab with McLeod TMS: built a real-time streaming pipeline filtering 3 telemetry topics, shipped the Connect UI, and delivered a 28-chart monitoring dashboard',
    ],
    tags: ['C#', 'TypeScript', 'GKE', 'Pub/Sub', 'Kafka', 'Flink', 'Terraform', 'BigQuery', 'Superset'],
  },
  {
    id: 'sun-life',
    role: 'SQL Server/Infrastructure DBA',
    company: 'Sun Life',
    time: 'Fall 2025',
    url: 'https://www.sunlife.com/',
    bullets: [
      'Automated mapping of 400+ CIS standards to Imperva scans across 5 database platforms (MSSQL, PostgreSQL, MongoDB, Oracle, MySQL) with Python and OpenPyXL, cutting manual compliance review time by 70%',
      'Built operational security Splunk dashboards with 30+ panels for MSSQL, Guardium Data Encryption, and Oracle Key Vault monitoring suspicious logins, high traffic, and backup errors',
      'Automated Active Directory functional ID expiry monitoring in PowerShell and SQL across 600+ accounts in DEV, UAT, STAGE, and PROD environments',
      'Researched and proposed a Governance & Compliance AI Agent for Continuous Improvement, presenting feasibility, implementation, and impact to senior leadership',
    ],
    tags: ['SQL Server', 'PostgreSQL', 'Python', 'PowerShell', 'Splunk', 'Active Directory', 'Imperva'],
  },
  {
    id: 'code-ninjas',
    role: 'Code Sensei / App Developer',
    company: 'Code Ninjas',
    time: 'Winter 2025',
    url: 'https://www.codeninjas.com/',
    bullets: [
      'Built a full-stack web app with Next.js, Tailwind CSS, and Firebase to manage and display 50+ student session statistics, with an admin CRUD dashboard and live session grid view',
      'Taught game development (scripting, tilemaps, sprite design) in Microsoft MakeCode Arcade, Roblox Studio, and Unity to 70+ students aged 5–12 each week',
      'Automated product updates for 400+ incomplete listings using the Shopify API',
      'Automated time-format standardization in Excel spreadsheets with Python, speeding up data entry by 4x',
    ],
    tags: ['Next.js', 'Tailwind CSS', 'Firebase', 'Python', 'Unity', 'Roblox', 'C#', 'JavaScript'],
  },
  {
    id: 'young-engineers',
    role: 'Robotics Camp Supervisor',
    company: 'Young Engineers',
    time: 'Summer 2024',
    url: 'https://youngengineers.org/',
    bullets: [
      'Developed and taught engineering/STEM curriculum for children ages 4–10',
      'Managed 15+ counselors across camp sessions',
      'Guided 100+ students in robotics and programming projects',
      'Designed daily lessons, crafts, and activities around robotics and engineering principles',
    ],
    tags: ['STEM', 'Curriculum Design', 'Team Management', 'Robotics'],
  },
]

const monogram = (company: string) => company.split(' ').map((word) => word[0]).join('').slice(0, 2)

export const experience: CardItem[] = roles.map((role) => ({
  id: role.id,
  title: role.role,
  summary: `${role.company} · ${role.time}`,
  // Placeholder visual until company artwork is chosen.
  visual: { type: 'monogram', text: monogram(role.company) },
  detail: {
    kicker: `EXPERIENCE · ${role.time.toUpperCase()}`,
    title: role.role,
    subtitle: role.company,
    bullets: role.bullets,
    tags: role.tags,
    link: { label: `Visit ${role.company}`, href: role.url },
  },
}))
