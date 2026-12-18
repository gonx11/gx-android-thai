import { useAuth } from "@clerk/expo";
import {
  AuthView,
  type UserProfileCustomPage,
  UserProfileView,
} from "@clerk/expo/native-components";
import { useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { hasCloudPublicConfig } from "../cloud/publicConfig";
import { T3ConnectProfilePage } from "../cloud/T3ConnectProfilePage";

const USER_PROFILE_CUSTOM_PAGES = [
  {
    path: "t3-connect",
    label: "T3 Connect",
    icon: "globe",
    content: <T3ConnectProfilePage />,
  },
] satisfies UserProfileCustomPage[];

// Without cloud config the app has no entry point here and appLinking drops the deep link.
export function SettingsAuthRouteScreen() {
  return hasCloudPublicConfig() ? <ConfiguredSettingsAuthRouteScreen /> : null;
}

function ConfiguredSettingsAuthRouteScreen() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const navigation = useNavigation();
  const handleHostBack = () => navigation.goBack();
  // Fixed once Clerk loads so signing in closes instead of flashing the profile,
  // and signing out pops back instead of flashing the sign-in form.
  const [shownSignedIn, setShownSignedIn] = useState<boolean | null>(null);
  if (isLoaded && shownSignedIn === null) setShownSignedIn(isSignedIn === true);

  // Clerk reports sign-in and sign-out only through its auth store (the native
  // auth/profile views and the T3 Connect page can change it), so this follows that store.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes auth screen once Clerk reports sign-in or sign-out finished
  useEffect(() => {
    if (shownSignedIn !== null && isLoaded && (isSignedIn === true) !== shownSignedIn) {
      navigation.goBack();
    }
  }, [isLoaded, isSignedIn, navigation, shownSignedIn]);

  return (
    <View collapsable={false} className="flex-1 overflow-hidden bg-sheet">
      {shownSignedIn === null ? null : shownSignedIn ? (
        <UserProfileView
          customPages={USER_PROFILE_CUSTOM_PAGES}
          isDismissible={false}
          onHostBack={handleHostBack}
        />
      ) : (
        <AuthView isDismissible={false} onHostBack={handleHostBack} />
      )}
    </View>
  );
}
