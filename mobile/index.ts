// First, and on its own: the shared code reads these browser features on load.
import './src/platform/install'
// Next, so the phone can wake the app for a nearby place without showing it.
import './src/alerts/phone'
import { registerRootComponent } from 'expo'
import App from './src/App'

registerRootComponent(App)
