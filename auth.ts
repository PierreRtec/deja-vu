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
  };
});
