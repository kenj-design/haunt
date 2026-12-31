/**
 * Lets the app import the web app's own rules and data code from `../src`.
 *
 * Nothing is copied, so the two apps cannot drift apart. Three files there only
 * make sense in a browser build, and are swapped for the phone's versions below.
 */
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const shared = path.resolve(__dirname, '../src')
const config = getDefaultConfig(__dirname)

config.watchFolders = [...(config.watchFolders ?? []), shared]

const swaps = {
  [path.join(shared, 'config')]: path.join(__dirname, 'src/platform/config.ts'),
  [path.join(shared, 'data/supabase/client')]: path.join(__dirname, 'src/platform/supabaseClient.ts'),
  [path.join(shared, 'data/supabase/preparePhoto')]: path.join(__dirname, 'src/platform/preparePhoto.ts'),
}

config.resolver.resolveRequest = (context, name, platform) => {
  let target = name
  if (name.startsWith('@haunt/')) target = path.join(shared, name.slice('@haunt/'.length))

  const fromShared = context.originModulePath.startsWith(shared + path.sep)
  if (fromShared && name.startsWith('.')) {
    target = path.resolve(path.dirname(context.originModulePath), name)
  }
  if (swaps[target]) return { type: 'sourceFile', filePath: swaps[target] }

  // Packages always come from this folder, never the web app's node_modules:
  // two copies of one library is how sessions and hooks quietly break.
  if (fromShared && !name.startsWith('.')) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(__dirname, 'index.ts') },
      target,
      platform,
    )
  }
  return context.resolveRequest(context, target, platform)
}

module.exports = config
