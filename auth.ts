import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import NeonAdapter from '@auth/neon-adapter';
import { Pool } from '@neondatabase/serverless';

// Ne JAMAIS créer le Pool ici, au niveau du module : Neon ne garde pas de
// pool vivant entre deux requêtes. La factory ci-dessous est rappelée à chaque requête.
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  return {
    adapter: NeonAdapter(pool),
    providers: [
      Google({
        // AUTH_GOOGLE_ID et AUTH_GOOGLE_SECRET sont lus automatiquement (Auth.js v5).
        authorization: {
          params: {
            // drive.readonly : lecture seule du Drive pour récupérer l'export Instagram.
            scope: [
              'openid',
              'email',
              'profile',
              'https://www.googleapis.com/auth/drive.readonly',
            ].join(' '),
            // offline + consent : force Google à renvoyer un refresh_token,
            // persisté par l'adapter dans la table accounts.
            access_type: 'offline',
            prompt: 'consent',
            response_type: 'code',
          },
        },
      }),
    ],
    events: {
      // Auth.js n'écrit les jetons qu'au premier lien du compte. Sans cette mise
      // à jour, se reconnecter garderait le refresh_token mort en base.
      async signIn({ account }) {
        if (account?.provider !== 'google' || !account.refresh_token) return;
        await pool.query(
          `UPDATE accounts SET refresh_token = $1, access_token = $2, expires_at = $3, scope = $4
           WHERE provider = 'google' AND "providerAccountId" = $5`,
          [
            account.refresh_token,
            account.access_token ?? null,
            account.expires_at ?? null,
            account.scope ?? null,
            account.providerAccountId,
          ],
        );
      },
    },
    callbacks: {
      // Stratégie base de données : l'id n'est pas dans la session par défaut.
      // On l'y met pour scoper chaque recherche à l'historique de son propriétaire.
      // Forme explicite : `session` est ici la ligne brute de l'adapter (avec
      // sessionToken) ; la renvoyer telle quelle exposerait le jeton httpOnly
      // dans /api/auth/session, lisible en JS.
      session({ session, user }) {
        return {
          expires: session.expires,
          user: { id: user.id, name: user.name, email: user.email, image: user.image },
        } as typeof session;
      },
    },
  };
});

/** users.id de la session courante, ou null si non connecté. */
export async function currentUserId(): Promise<number | null> {
  const session = await auth();
  const id = Number(session?.user?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}
