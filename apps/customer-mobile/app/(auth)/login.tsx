import { Redirect } from 'expo-router';

export default function CustomerLoginRedirectScreen() {
  return <Redirect href="/(auth)/welcome?step=2&openAuth=1" />;
}
