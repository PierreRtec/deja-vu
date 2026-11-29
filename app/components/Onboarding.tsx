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
  // Libellés relevés sur le vrai parcours Meta (30/11/2026), mobile, en français.
  const steps: Step[] = [
    {
      title: 'Crée une exportation',
      body: (
        <>
          Le bouton ci-dessus ouvre <b>Exporter vos informations</b> (Centre de comptes Meta). Touche{' '}
          <b>Créer une exportation</b>.
        </>
      ),
      capture: { src: '/onboarding/step-1-exporter.webp', alt: 'Écran Meta « Exporter vos informations » avec le bouton « Créer une exportation »' },
    },
    {
      title: 'Choisis ton Instagram et un service externe',
      body: (
        <>
          Sélectionne ton profil <b>Instagram</b>, puis <b>Exporter vers un service externe</b>.
        </>
      ),
      capture: { src: '/onboarding/step-2-service-externe.webp', alt: 'Écran Meta « Choisir où exporter » avec l’option « Exporter vers un service externe »' },
    },
    {
      title: 'Sélectionne Google Drive',
      body: (
        <>
          Coche <b>Google Drive</b>, puis <b>Suivant</b>.
        </>
      ),
      capture: { src: '/onboarding/step-3-google-drive.webp', alt: 'Liste des services externes, Google Drive coché' },
    },
    {
      title: 'Tous les jours, pendant 3 ans',
      body: (
        <>
          Choisis <b>Tous les jours</b> et la durée la plus longue, <b>3 ans</b>, puis <b>Suivant</b>.
          Chaque envoi ne contient que les nouveautés depuis le précédent.
        </>
      ),
      capture: { src: '/onboarding/step-4-frequence.webp', alt: 'Écran Meta de fréquence : « Tous les jours » et « 3 ans » sélectionnés' },
    },
    {
      title: 'Associe ton Google Drive',
      body: (
        <>
          Touche <b>Associer</b> et connecte{' '}
          {email ? <b className="email">{email}</b> : 'le même compte Google qu’ici'}. C&apos;est ce
          Drive que Déjà Vu lit : un autre compte et rien n&apos;arrivera ici.
        </>
      ),
      capture: { src: '/onboarding/step-5-associer.webp', alt: 'Écran Meta « Connexion à Google Drive » avec le bouton « Associer »' },
    },
    {
      title: 'Vérifie le format, puis lance',
      body: (
        <>
          De retour sur Meta, contrôle ces réglages avant de lancer l&apos;exportation :
          <ul className="settings">
            <li>
              <span>Format</span>
              <b>JSON</b>
            </li>
            <li>
              <span>Informations</span>
              <b>Toutes</b>
            </li>
          </ul>
          <p className="step-note">
            En HTML, Déjà Vu ne peut rien lire. Le premier envoi met quelques heures à arriver.
          </p>
        </>
      ),
    },
  ];

  return (
    <section className="onboarding" aria-labelledby="onb-title">
      <h2 id="onb-title">Branche ton Instagram</h2>
      <p className="onb-lead">
        Instagram peut déposer chaque jour une copie de ce que tu regardes sur ton Google Drive. Déjà Vu
        la lit, en lecture seule, et la rend cherchable. À faire une seule fois, environ 3 minutes,
        idéalement sur ton téléphone.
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
