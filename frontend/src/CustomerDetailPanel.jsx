export default function CustomerDetailPanel({ customer, entries, language, money }) {
  const history = entries.filter(entry => entry.customerId === customer.id).slice(0, 8);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';

  return <section className="customer-detail-panel" aria-labelledby="customer-detail-title">
    <div className="customer-profile-head">
      <span className="customer-avatar">{customer.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase(locale) || '').join('')}</span>
      <div><span className="eyebrow">CUSTOMER KHATA</span><h2 id="customer-detail-title">{customer.name}</h2><small>Added {customer.created_at ? new Date(customer.created_at).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : 'date unavailable'}</small></div>
      <div className="customer-profile-balance"><span>Current balance</span><strong>{money(customer.balance)}</strong></div>
    </div>
    <div className="customer-history-heading"><div><span className="eyebrow">DATED LEDGER</span><h3>Transactions</h3></div><span>{history.length} recent</span></div>
    <div className="customer-history-list">{history.length ? history.map(entry => <article className="customer-history-row" key={entry.id}>
      <span className={`activity-type ${entry.type}`}>{entry.type === 'credit' ? '↗' : '↙'}</span>
      <div><strong>{entry.note || (entry.type === 'credit' ? 'Udhaar added' : 'Payment received')}</strong><small>{new Date(entry.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</small></div>
      <b className={entry.type}>{entry.type === 'credit' ? '+' : '−'}{money(entry.amount)}</b>
    </article>) : <div className="empty-state"><strong>No transactions yet</strong><p>New udhaar and repayments for this customer will appear here with the date.</p></div>}</div>
  </section>;
}
