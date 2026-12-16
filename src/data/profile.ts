import burlingtonAvif from '../assets/burlington.avif'
import burlington from '../assets/burlington.webp'
import coupleAvif from '../assets/couple.avif'
import couple from '../assets/couple.webp'
import fergusAvif from '../assets/fergus.avif'
import fergus from '../assets/fergus.webp'
import portraitAvif from '../assets/portrait.avif'
import portrait from '../assets/portrait.webp'

export const profile = {
  name: 'William Shen',
  wordmark: 'william shen',
  alias: 'uselessleaf',
  /** Hero slideshow. `position` is the CSS object-position used to crop each photo into the portrait frame. */
  portraits: [
    {
      avif: portraitAvif, src: portrait, width: 1000, height: 1162, position: '50% 20%',
      alt: 'William Shen smiling beside a giant pink lobster statue',
      caption: 'lobster on the east coast',
    },
    {
      avif: burlingtonAvif, src: burlington, width: 1280, height: 960, position: '60% 50%',
      alt: 'William Shen leaning on a blue railing and looking out over the lake from a pier in Burlington',
      caption: 'went salmon watching',
    },
    {
      avif: fergusAvif, src: fergus, width: 1280, height: 960, position: '90% 50%',
      alt: 'William Shen smiling on a bridge overlooking the Grand River in Fergus at dusk',
      caption: 'the grand river in fergus',
    },
    {
      avif: coupleAvif, src: couple, width: 960, height: 1280, position: '50% 30%',
      alt: 'William Shen and his girlfriend dressed up for an evening event beside a silver Christmas tree',
      caption: 'me and my lovely girlfriend',
    },
  ],
  resume: {
    href: '/resume.pdf',
  },
  bio: 'third-year math student at uwaterloo who likes software dev, games, good food, and jesus',
  now: [
    {
      heading: '3b term @ uwaterloo',
      items: [
        { code: 'CS 487', text: 'Introduction to Symbolic Computation' },
        { code: 'STAT 340', text: 'Stochastic Simulation Methods' },
        { code: 'CO 487', text: 'Applied Cryptography' },
        { code: 'MTHEL 298', text: 'Mathematics Elective Topics 2' },
        { code: 'CLAS 104', text: 'Classical Mythology' },
      ],
    },
    {
      heading: 'personal',
      items: [
        { text: 'reading philippians and exodus' },
        { text: 'pushing for diamond rank in mcsr ranked' },
        { text: 'chasing a sub-9 global 3×3 average in speedcubing' },
      ],
    },
    {
      heading: 'projects',
      items: [
        { text: 'getting into content creation' },
      ],
    },
  ],
}
