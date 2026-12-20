export default function OfflinePage() {
  return (
    <div style={{ maxWidth: 480, margin: '70px auto 0', textAlign: 'center' }}>
      <div className="kicker">Sin conexión</div>
      <h1 className="h2" style={{ margin: '10px 0 12px' }}>
        Puente <em>sin señal.</em>
      </h1>
      <p className="muted" style={{ fontSize: 13.5 }}>
        No hay internet ahora mismo. Tus planes recientes siguen guardados; vuelve a intentar cuando tengas conexión.
      </p>
      <div style={{ marginTop: 18 }}>
        <a className="chipbtn" href="/">
          Reintentar
        </a>
      </div>
    </div>
  );
}
