import burlingtonAvif from '../assets/burlington.avif'
import burlington from '../assets/burlington.webp'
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
      caption: 'east coast road trip, me with a lobster',
    },
    {
      avif: burlingtonAvif, src: burlington, width: 1280, height: 960, position: '60% 50%',
      alt: 'William Shen leaning on a blue railing and looking out over the lake from a pier in Burlington',
      caption: 'went salmon watching',
    },
  ],
  resume: {
    href: '/resume.pdf',
  },
  bio: 'third-year math student at uwaterloo who likes software dev, games, good food, and jesus',
  now: '3b term @ uwaterloo',
}
