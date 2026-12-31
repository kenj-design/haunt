// First, and on its own: the shared code reads these browser features on load.
import './src/platform/install'
import { registerRootComponent } from 'expo'
import App from './src/App'

registerRootComponent(App)
