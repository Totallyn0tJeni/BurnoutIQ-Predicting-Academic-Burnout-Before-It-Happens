// BurnoutIQ has no sign-in yet: everyone uses one local "Student" profile.
// When sign-in is added, this hook is the one place to change.
export function useAuth() {
  const user = {
    id: "default-user",
    username: "student",
    firstName: "Student",
    email: "student@burnoutiq.app",
  };

  return {
    user,
    isLoading: false,
    isAuthenticated: true,
    logout: () => {},
    isLoggingOut: false,
  };
}
