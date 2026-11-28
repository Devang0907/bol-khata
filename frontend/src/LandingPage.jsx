import { useEffect } from 'react';

const Arrow = () => <span aria-hidden="true">↗</span>;

function MiniPhone() {
  return <div className="phone-wrap" aria-label="Bol Khata app preview">
    <div className="phone-shadow" />
    <div className="phone-ui">
      <div className="phone-top"><span className="phone-menu">☰</span><span className="phone-avatar">RK</span></div>
      <div className="phone-balance-label">Total udhaar</div><div className="phone-balance">₹18,420<small>.00</small></div>
      <div className="phone-subhead"><strong>Khata</strong><span>＋</span></div>
      <div className="phone-bank-card"><span>bol khata</span><strong>₹8,420<small>.00</small></strong><small>SHOP BALANCE</small></div>
      <div className="phone-subhead activity-title"><strong>Recent activity</strong><span>•••</span></div>
      <div className="phone-activity"><i className="activity-avatar avatar-orange">D</i><span><b>Devang</b><small>Udhaar · just now</small></span><strong>+ ₹120</strong></div>
      <div className="phone-activity"><i className="activity-avatar avatar-blue">S</i><span><b>Seema</b><small>Paid back · 10:24</small></span><strong className="paid-amount">− ₹500</strong></div>
      <div className="phone-nav"><span>⌂</span><span>◷</span><span>◉</span><span>☻</span></div>
    </div>
  </div>;
}

export default function LandingPage() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('reveal-ready');
    const items = document.querySelectorAll('[data-reveal]');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.dataset.visible = 'true';
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.14 });
    items.forEach(item => observer.observe(item));
    return () => { observer.disconnect(); root.classList.remove('reveal-ready'); };
  }, []);

  return <main className="axora-page">
    <div className="axora-frame">
      <header className="axora-nav">
        <a className="axora-logo" href="/" aria-label="Bol Khata home">bol<span>khata.</span></a>
        <nav aria-label="Main navigation"><a href="#stats">Stats</a><a href="#features">Features</a><a href="#support">Support</a></nav>
        <div className="axora-nav-actions"><a href="/login">Log in</a><a className="pill-button black-button" href="/signup">Sign up</a></div>
      </header>

      <section className="axora-hero" aria-labelledby="hero-heading">
        <div className="hero-orb orb-left" /><div className="hero-orb orb-right" />
        <div className="hero-card hero-card-left"><span className="card-network">BOL KHATA</span><strong>₹ 8,420<span>.00</span></strong><small>SHOP BALANCE</small><i>◌◌◌◌ &nbsp; 4928</i></div>
        <div className="hero-card hero-card-right"><span className="card-network">TODAY’S ENTRY</span><strong>+ ₹ 120</strong><small>DEVANG · UDHAAR</small><i>✓ &nbsp; SAVED TO KHATA</i></div>
        <h1 id="hero-heading">Your khata, in<br />full <span>voice control.</span></h1>
        <div className="hero-bottom-copy"><p>Say the amount. Say the name.<br />Keep your shop moving.</p><a className="store-button" href="/signup"><span className="store-icon">ब</span><span><small>GET STARTED WITH</small><strong>Bol Khata</strong></span><Arrow /></a><a className="store-button" href="#features"><span className="store-icon play-icon">▶</span><span><small>MADE FOR YOUR SHOP</small><strong>See how it works</strong></span><span className="button-arrow">↓</span></a></div>
        <span className="hero-stamp">SAY IT.<br />SAVE IT.</span>
      </section>
    </div>

    <section className="stats-section" id="stats" data-reveal>
      <div className="stats-heading"><div><span className="eyebrow">A BETTER WAY TO KEEP YOUR KHATA</span><h2>Small effort.<br />Clearer books.</h2></div><p>Every entry, balance and customer khata in one calm place. Made for real shop days.</p></div>
      <div className="stats-grid">
        <article className="stat-card stat-card-three"><span className="stat-orb"/><strong>0</strong><p>forms to fill<br />at the counter</p><span className="stat-symbol">hands-free khata</span></article>
        <article className="stat-card stat-card-two"><span className="stat-orb"/><strong>1</strong><p>spoken line to<br />log an entry</p><span className="stat-symbol">120 Devang ↗</span></article>
        <article className="stat-card stat-card-one"><span className="stat-orb"/><strong>2</strong><p>languages, one<br />easy voice flow</p><span className="stat-symbol">अ · A</span></article>
      </div>
    </section>

    <section className="manifesto" data-reveal><p><span>Speak naturally,</span> keep your<br /><em>books clear.</em> Every customer,<br />every udhaar, <span>in one app.</span></p></section>

    <section className="feature-panel feature-balance" id="features" data-reveal>
      <div className="feature-copy"><span className="eyebrow">01 — BALANCE & KHATA</span><h2>Know what’s<br />on every khata.</h2><p>See what’s owed at a glance. Each customer gets a clear running balance, so you always know where things stand.</p><a href="/signup" className="pill-button black-button">Explore your khata <Arrow /></a></div>
      <div className="feature-visual balance-visual"><div className="visual-wash wash-lilac"/><MiniPhone/><div className="balance-float"><span className="float-icon">↗</span><span><small>THIS WEEK</small><strong>₹2,480 <i>+12%</i></strong></span></div><div className="tiny-note note-balance">BALANCE UPDATED <b>✓</b></div></div>
    </section>

    <section className="feature-panel feature-activity" data-reveal>
      <div className="feature-copy"><span className="eyebrow">02 — REAL-TIME ACTIVITY</span><h2>Every entry,<br />right where you<br />need it.</h2><p>Udhaar and repayments show up as they happen. No flipping through pages or trying to remember what was said.</p><a href="/signup" className="pill-button black-button">Keep it all in view <Arrow /></a></div>
      <div className="feature-visual activity-visual"><div className="visual-wash wash-peach"/><div className="activity-stack"><article><i className="activity-avatar avatar-orange">D</i><span><b>Devang Patil</b><small>Udhaar added · Today, 11:42</small></span><strong>+ ₹120</strong></article><article><i className="activity-avatar avatar-blue">S</i><span><b>Seema Stores</b><small>Payment received · Today, 10:18</small></span><strong className="paid-amount">− ₹500</strong></article><article><i className="activity-avatar avatar-green">M</i><span><b>Mahesh</b><small>Udhaar added · Yesterday</small></span><strong>+ ₹760</strong></article></div><div className="daily-card"><span>THIS MONTH</span><strong>₹ 24,680</strong><small>Across 38 entries <b>↗ 8.4%</b></small><div className="bar-chart">{[28,42,34,58,43,66,51,78,59,88,65,100,72,84,57,68,40,55,31,62].map((height, index) => <i key={index} style={{ '--bar': `${height}%` }} />)}</div></div></div>
    </section>

    <section className="feature-panel feature-goals" data-reveal>
      <div className="feature-copy"><span className="eyebrow">03 — VOICE-FIRST, BY DESIGN</span><h2>Busy hands?<br />Just say it.</h2><p>Record a sale without stopping the conversation. Speak in Hindi or English and check what Bol Khata heard before it saves.</p><a href="/signup" className="pill-button black-button">Try a voice entry <Arrow /></a></div>
      <div className="feature-visual voice-visual"><div className="visual-wash wash-mint"/><div className="voice-device"><div className="device-top"><span>bol khata</span><span>● ● ●</span></div><div className="voice-wave"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div><span className="heard-label">I HEARD</span><strong className="heard-text">120 <em>Devang</em></strong><div className="heard-divider"/><div className="heard-summary"><span>Customer khata</span><b>Devang</b><span>Amount</span><b>₹120</b></div><div className="voice-confirm">✓ &nbsp; Saved to Devang’s khata</div></div><div className="floating-language">◉ &nbsp; Hindi · English</div><div className="voice-star">✳</div></div>
    </section>

    <section className="support-section" id="support" data-reveal><span className="eyebrow">HERE WHEN YOU NEED US</span><h2>Help is just a<br /><em>tap away.</em></h2><p>Simple to get started. Easy to use every day.</p><div className="support-demo"><div className="support-avatar">ब</div><div className="support-bubble"><span>Bol Khata support</span><strong>Namaste! How can we help today?</strong><small>Usually replies in a few minutes</small></div><div className="typing-indicator"><i/><i/><i/></div></div></section>

    <section className="closing-section" data-reveal><div className="closing-blob blob-one"/><div className="closing-blob blob-two"/><span className="eyebrow">YOUR NEXT SHOP DAY, A LITTLE LIGHTER</span><h2>Take the next<br />step.</h2><p>Start a clearer khata today. It begins with one spoken entry.</p><a className="pill-button black-button" href="/signup">Create your khata <Arrow /></a></section>

    <footer className="axora-footer"><a className="axora-logo" href="/">bol<span>khata.</span></a><div className="footer-column"><strong>Navigation</strong><a href="#stats">Stats</a><a href="#features">Features</a><a href="#support">Support</a></div><div className="footer-column"><strong>Your account</strong><a href="/login">Log in</a><a href="/signup">Sign up</a><a href="/app">Open khata</a></div><div className="footer-column"><strong>Made for</strong><span>Local shops</span><span>India · Hindi · English</span></div><div className="footer-bottom"><span>Bol Khata · A voice-first shop ledger</span><span>Keep your counter moving.</span></div></footer>
  </main>;
}
