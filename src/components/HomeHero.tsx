/**
 * Home page hero section.
 *
 * Large rotated "Patrick's List" heading with halftone circle decoration
 * and a sticker-style location tagline.
 */

export function HomeHero() {
  return (
    /*
     * overflowX:clip clips the .halftone-circle that extends right:-30px
     * without creating a scroll container (safe for sticky header).
     * containerType lets the title size from this column, not only the window,
     * so the docked chat panel can't cut it off.
     */
    <section style={{ position: 'relative', padding: '24px 0 36px', overflowX: 'clip', containerType: 'inline-size' }}>
      <div className="halftone-circle" aria-hidden="true" />
      <h1 style={{
        fontFamily:    'var(--font-display)',
        fontWeight:    400,
        fontSize:      'clamp(64px, min(19vw, 21cqi), 190px)',
        lineHeight:    0.86,
        margin:        0,
        transform:     'rotate(-3deg)',
        letterSpacing: '-0.01em',
        position:      'relative',
        zIndex:        1,
      }}>
        Patrick's<br />
        <span style={{
          display:    'inline-block',
          background: 'var(--fluo)',
          padding:    '0 0.12em',
          marginLeft: '0.3em',
          transform:  'rotate(2deg)',
          boxShadow:  '5px 5px 0 var(--ink)',
        }}>
          List
        </span>
      </h1>
      <div style={{
        display:    'inline-block',
        marginTop:  '28px',
        background: 'var(--ink)',
        color:      'var(--paper)',
        padding:    '10px 14px',
        transform:  'rotate(1deg)',
        fontFamily: 'var(--font-body)',
        fontSize:   '17px',
        maxWidth:   '30ch',
        position:   'relative',
        zIndex:     1,
      }}>
        Patrick's list of favorite places near Priest &amp; University in Tempe, AZ.
      </div>
    </section>
  )
}
