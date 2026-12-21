import type { AppProps } from "next/app";
import Layout from "../src/Layout";
import ThemeProvider from "../styles/themeContext";
import theme from "./../styles/theme";
import "./../styles/globals.scss";
import "./../styles/footer.scss";
import "./../styles/donations.scss";
import "./../styles/projects.scss";
import "./../styles/common.scss";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import { CacheProvider, EmotionCache } from "@emotion/react";
import createEmotionCache from "styles/createEmotionCache";
import MuiTheme from "styles/muiTheme";
import { appWithTranslation } from "next-i18next";
import QueryParamProvider from "../src/Layout/QueryParamContext";
import { Auth0Provider } from "@auth0/auth0-react";
import React from "react";
import { browserNotCompatible } from "../src/Utils/browsercheck";
import BrowserNotSupported from "./../src/Common/ContentLoaders/BrowserNotSupported";
import MisconfiguredEnvironment from "src/Common/ContentLoaders/MisconfiguredEnvironment";
import nextI18NextConfig from "../next-i18next.config.js";

// Client-side cache, shared for the whole session of the user in the browser.
const clientSideEmotionCache = createEmotionCache();

interface MyAppProps extends AppProps {
  emotionCache?: EmotionCache;
}

function MyApp({
  Component,
  pageProps,
  emotionCache = clientSideEmotionCache,
}: MyAppProps) {
  const [browserIncompatible, setBrowserIncompatible] = React.useState(false);
  React.useEffect(() => {
    setBrowserIncompatible(browserNotCompatible());
  }, []);

  if (browserIncompatible) {
    return <BrowserNotSupported />;
  } else if (!process.env.AUTH0_CUSTOM_DOMAIN || !process.env.AUTH0_CLIENT_ID) {
    return <MisconfiguredEnvironment />;
  } else {
    return (
      <CacheProvider value={emotionCache}>
        <Auth0Provider
          domain={process.env.AUTH0_CUSTOM_DOMAIN}
          clientId={process.env.AUTH0_CLIENT_ID}
          // Safety net: loginWithRedirect does not fall back to the current origin, and Auth0 rejects a login with no redirect_uri because our callback URLs use a wildcard. The "" on the server is replaced when the browser loads.
          redirectUri={
            typeof window !== "undefined" ? window.location.origin : ""
          }
          cacheLocation={"localstorage"}
          audience={"urn:plant-for-the-planet"}
          useRefreshTokens={true}
        >
          <ThemeProvider>
            <MuiThemeProvider theme={MuiTheme}>
              <QueryParamProvider>
                <CssBaseline />
                <style jsx global>
                  {theme}
                </style>
                <Layout>
                  <Component {...pageProps} />
                </Layout>
              </QueryParamProvider>
            </MuiThemeProvider>
          </ThemeProvider>
        </Auth0Provider>
      </CacheProvider>
    );
  }
}

// Only uncomment this method if you have blocking data requirements for
// every single page in your application. This disables the ability to
// perform automatic static optimization, causing every page in your app to
// be server-side rendered.
//
// MyApp.getInitialProps = async (appContext: AppContext) => {
//   // calls page's `getInitialProps` and fills `appProps.pageProps`
//   const appProps = await App.getInitialProps(appContext);

//   return { ...appProps }
// }

export default appWithTranslation(MyApp, nextI18NextConfig);
