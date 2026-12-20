import Link from 'next/link';

const STEPS = [
  { n: '01', t: 'Publica un plan', d: 'Un café, una cena, música en vivo, una caminata. Día, hora y zona aproximada. La IA te ayuda a escribir la idea.' },
  { n: '02', t: 'Aplican', d: 'Quien quiera ir aplica con una línea. Solo perfiles verificados pueden postularse.' },
  { n: '03', t: 'Eliges a tu +1', d: 'Un lugar, un +1. Tú decides. La dirección exacta se revela cuando ambos aceptan.' },
  { n: '04', t: 'Se conocen', d: 'Chat traducido, regalos y herramientas de cita segura. El plan se hace realidad.' },
];

const FEATURES = [
  { k: '01', t: 'El plan es la idea', d: 'La actividad es el punto de partida, no el swipe. Menos conversaciones eternas, más citas de verdad.' },
  { k: '02', t: 'Regalos con intención', d: 'El extranjero compra monedas y envía regalos: una rosa, un café, un diamante. Quien recibe, gana.' },
  { k: '03', t: 'Conversación que se paga', d: 'Cada anfitriona decide su tarifa por minuto. El 65% de lo que se gasta va a quien conversa en Cuba.' },
  { k: '04', t: 'Perfiles privados', d: 'El plan se ve; las fotos se revelan cuando ambos aceptan. Apertura al principio, control al final.' },
  { k: '05', t: 'Gente real, verificada', d: 'Selfie, documento y revisión de perfiles. Menos estafas, menos perfiles falsos, más confianza.' },
  { k: '06', t: 'Ligera y bilingüe', d: 'PWA instalable, modo datos bajos y traducción ES⇄EN en el chat. Pensada para Cuba y para el mundo.' },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">App de primeras citas · Cuba y el mundo</div>
          <h1 className="h1">
            El plan
            <br />
            <em>es la cita.</em>
          </h1>
          <p className="lede">
            No es una app de citas. Es una app de <b>primeras citas</b>: publicas un plan, aplican y eliges a tu{' '}
            <b>+1</b>. Y cuando la conversación fluye, hay <b>regalos</b> y <b>charlas de pago</b>: quien conversa en Cuba
            gana. Menos swipe, más vida.
          </p>
          <div className="hero-actions">
            <Link className="chipbtn" href="/planes">
              Ver planes
            </Link>
            <Link className="chipbtn line" href="/login">
              Entrar o crear cuenta
            </Link>
          </div>
          <div className="hero-meta">
            <div>
              <b>+1</b>
              <span>Un plan, un acompañante</span>
            </div>
            <div>
              <b>65%</b>
              <span>Para quien conversa</span>
            </div>
            <div>
              <b>$0</b>
              <span>Para Cuba, siempre</span>
            </div>
          </div>
        </div>
        <div className="hero-art">
          <div className="art-block">
            <div className="sun" />
            <div className="wave" />
            <div className="wave wave2" />
            <div className="figure" />
          </div>
          <div className="float-card">
            <div className="kicker">Plan destacado</div>
            <div className="float-title">Cena en un paladar</div>
            <div className="float-meta">Vie · 20:00 · Vedado</div>
            <div className="float-row">
              <b>+1</b>
              <span>14 quieren ir</span>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="sec-head">
          <div>
            <div className="kicker">Cómo funciona</div>
            <h2 className="h2">
              Cuatro pasos,
              <br />
              <em>una cita real.</em>
            </h2>
          </div>
        </div>
        <div className="steps">
          {STEPS.map((s) => (
            <div className="step" key={s.n}>
              <div className="n">{s.n}</div>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="sec">
        <div className="sec-head">
          <div>
            <div className="kicker">La filosofía</div>
            <h2 className="h2">
              El plan acerca.
              <br />
              <em>La conversación sostiene.</em>
            </h2>
          </div>
        </div>
        <div className="features">
          {FEATURES.map((f) => (
            <div className="fcard" key={f.k}>
              <div className="ico">{f.k}</div>
              <h3>{f.t}</h3>
              <p>{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="sec">
        <div className="card row between fwrap" style={{ padding: 24 }}>
          <div>
            <div className="kicker">Empieza hoy</div>
            <h2 className="h2" style={{ fontSize: 30 }}>
              Publica tu plan.
              <br />
              <em>Conoce a tu +1.</em>
            </h2>
          </div>
          <div className="row fwrap">
            <Link className="chipbtn terra" href="/planes/nuevo">
              Publicar un plan
            </Link>
            <Link className="chipbtn line" href="/login">
              Crear cuenta
            </Link>
          </div>
        </div>
      </section>

      <footer className="site">
        <div>
          <b style={{ fontFamily: 'var(--serif)' }}>Puente</b> · El plan es la cita.
        </div>
        <div>MVP técnico · PWA instalable · Cuba gratis, el exterior paga.</div>
      </footer>
    </>
  );
}
