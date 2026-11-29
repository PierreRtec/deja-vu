import { SyncButton } from './SyncButton';

// Écran du nouvel utilisateur (0 item capté) : tout ce qu'il faut pour que
// Instagram dépose chaque jour son activité sur le Drive relié à Déjà Vu.
// Parcours Meta « Exporter tes informations » (Centre de comptes).

const EXPORT_URL = 'https://accountscenter.instagram.com/info_and_permissions/dyi/';

type Step = {
  title: string;
  body: React.ReactNode;
  /** Capture du parcours Meta, dans public/onboarding/. */
  capture?: { src: string; alt: string };
};

function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 5h5v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 5l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Onboarding({ email }: { email: string | null }) {
  const steps: Step[] = [
    {
      title: "Ouvre l'export de tes informations",
      body: (
        <>
          Instagram, puis <b>Centre de comptes</b> &gt; <b>Tes informations et autorisations</b> &gt;{' '}
          <b>Exporter tes informations</b>. Le lien ci-dessus t&apos;y emmène directement.
        </>
      ),
    },
    {
      title: 'Crée une exportation vers Google Drive',
      body: (
        <>
          <b>Créer une exportation</b>, choisis ton compte Instagram, puis{' '}
          <b>Exporter vers un service externe</b> &gt; <b>Google Drive</b>. Connecte{' '}
          {email ? <b className="email">{email}</b> : 'le même compte Google qu’ici'} : c&apos;est ce
          Drive que Déjà Vu lit.
        </>
      ),
    },
    {
      title: "Règle l'export une fois pour toutes",
      body: (
        <ul className="settings">
          <li>
            <span>Fréquence</span>
            <b>Quotidienne</b>
          </li>
          <li>
            <span>Format</span>
            <b>JSON</b>
          </li>
          <li>
            <span>Informations</span>
            <b>Informations publicitaires</b>
          </li>
        </ul>
      ),
    },
    {
      title: "Lance l'export",
      body: (
        <>
          <b>Démarrer l&apos;exportation</b>. Meta prépare le premier envoi : compte quelques heures.
          Ensuite, chaque jour, ton activité arrive toute seule.
        </>
      ),
    },
  ];

  return (
    <section className="onboarding" aria-labelledby="onb-title">
      <h2 id="onb-title">Branche ton Instagram</h2>
      <p className="onb-lead">
        Instagram peut déposer chaque jour une copie de ce que tu regardes sur ton Google Drive. Déjà Vu
        la lit, en lecture seule, et la rend cherchable. À faire une seule fois, environ 3 minutes.
      </p>

      <a className="onb-cta" href={EXPORT_URL} target="_blank" rel="noopener noreferrer">
        Ouvrir l&apos;export Instagram
        <ExternalIcon />
      </a>

      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.title} className="step">
            <span className="step-num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="step-main">
              <h3>{s.title}</h3>
              <div className="step-body">{s.body}</div>
              {s.capture && (
                <figure className="capture">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.capture.src} alt={s.capture.alt} loading="lazy" />
                </figure>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="onb-wait">
        <h3>Ensuite</h3>
        <p>
          Déjà Vu vérifie ton Drive chaque nuit. Pas envie d&apos;attendre ? Lance la vérification dès que
          le premier export est arrivé.
        </p>
        <SyncButton />
      </div>
    </section>
  );
}
