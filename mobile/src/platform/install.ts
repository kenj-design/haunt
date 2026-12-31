/**
 * The few browser features the shared data code relies on, built from native ones.
 *
 * Doing it here keeps `../src/data` identical on the web and the phone. Anything
 * missing would fail quietly: without `navigator.onLine`, for one, the shared
 * code would report every refusal as a lost connection.
 */
import 'expo-sqlite/localStorage/install'
import * as Crypto from 'expo-crypto'
import * as Location from 'expo-location'
import * as Network from 'expo-network'

let online = true
const noteNetwork = (state: Network.NetworkState) => {
  // Unknown counts as online: a request that fails says more than a guess.
  online = state.isConnected !== false && state.isInternetReachable !== false
}
void Network.getNetworkStateAsync().then(noteNetwork, () => undefined)
Network.addNetworkStateListener(noteNetwork)

/** Asks permission if it hasn't been settled yet, so only call it from a tap. */
async function readPosition(options: PositionOptions = {}): Promise<GeolocationPosition> {
  const permission = await Location.requestForegroundPermissionsAsync()
  if (!permission.granted) throw new Error('location is off')

  const { maximumAge = 0, timeout, enableHighAccuracy } = options
  const recent = maximumAge > 0 ? await Location.getLastKnownPositionAsync({ maxAge: maximumAge }) : null
  if (recent) return recent as unknown as GeolocationPosition

  const fix = Location.getCurrentPositionAsync({
    accuracy: enableHighAccuracy ? Location.Accuracy.Highest : Location.Accuracy.Balanced,
  })
  if (!timeout) return (await fix) as unknown as GeolocationPosition

  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no position in time')), timeout)
  })
  try {
    return (await Promise.race([fix, late])) as unknown as GeolocationPosition
  } finally {
    clearTimeout(timer)
  }
}

const define = (target: object, name: string, value: PropertyDescriptor) =>
  Object.defineProperty(target, name, { configurable: true, ...value })

const root = globalThis as unknown as Record<string, object | undefined>
if (!root.navigator) define(globalThis, 'navigator', { value: {} })
define(root.navigator!, 'onLine', { get: () => online })
define(root.navigator!, 'geolocation', {
  value: {
    getCurrentPosition(
      success: PositionCallback,
      failure?: (cause: unknown) => void,
      options?: PositionOptions,
    ) {
      readPosition(options).then(success, (cause) => failure?.(cause))
    },
  },
})

if (!root.crypto) define(globalThis, 'crypto', { value: {} })
const webCrypto = root.crypto as Partial<Crypto>
if (!webCrypto.randomUUID) define(webCrypto, 'randomUUID', { value: () => Crypto.randomUUID() })
if (!webCrypto.getRandomValues) {
  define(webCrypto, 'getRandomValues', { value: Crypto.getRandomValues })
}
if (!webCrypto.subtle) {
  define(webCrypto, 'subtle', {
    value: {
      digest: (algorithm: string, data: BufferSource) =>
        Crypto.digest(algorithm as Crypto.CryptoDigestAlgorithm, data),
    },
  })
}
