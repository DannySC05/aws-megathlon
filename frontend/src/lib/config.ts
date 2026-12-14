export const config = {
  apiUrl: (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8787/api/v1',
  auth: ((import.meta.env.VITE_AUTH_PROVIDER as string | undefined) ?? 'local') as 'local' | 'cognito',
  cognitoDomain: (import.meta.env.VITE_COGNITO_DOMAIN as string | undefined) ?? '',
  cognitoClientId: (import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined) ?? '',
};
