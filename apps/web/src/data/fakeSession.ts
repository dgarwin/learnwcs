// The fake build's one bit of sign-in state, shared by the fake data client
// and the fake onboarding auth: logging out hides your dancer until you log in.
export const fakeSession = { signedOut: false, email: 'you@example.com' as string | null }
