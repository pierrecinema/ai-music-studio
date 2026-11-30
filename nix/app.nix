# AI Music Studio built from source - this is what `nix build .#` produces.
#
# Everything comes from the store: the Electron runtime is the very version the project pins (the same one
# the AppImage ships), the npm packages come from pnpm-lock.yaml, and the result is a normal program - no
# FUSE, no /lib64, no download of a release.
#
# The Python in the PATH is the interpreter the app uses to install its AI engines: on NixOS there is none
# otherwise and the installer would have nothing to talk to (Settings -> AI Engines shows which one it is).
{
  lib,
  stdenv,
  pluginHost ? null,
  pnpm,
  fetchurl,
  fetchzip,
  fetchPnpmDeps,
  pnpmConfigHook,
  nodejs_22,
  python311,
  unzip,
  patchelf,
  autoPatchelfHook,
  makeWrapper,
  wrapGAppsHook3,
  gtk3,
  nss,
  nspr,
  libxkbcommon,
  alsa-lib,
  libGL,
  mesa,
  libdrm,
  libpulseaudio,
  cups,
  libx11,
  libxscrnsaver,
  expat,
  libuuid,
  dbus,
  zlib,
}:

let
  packageJson = lib.importJSON ../apps/desktop/package.json;

  # the runtime the project pins in apps/desktop/package.json; update the hash with
  #   nix-prefetch-url --unpack <url>
  electronVersion = "29.4.6";
  electronDist = fetchzip {
    url = "https://github.com/electron/electron/releases/download/v${electronVersion}/electron-v${electronVersion}-linux-x64.zip";
    hash = "sha256-zyWXeebTjpGZtTmzw5CmgqOpYHPWTHazscAUMsUzm/w=";
    stripRoot = false;
  };
in
stdenv.mkDerivation (finalAttrs: {
  pname = "ai-music-studio";
  version = packageJson.version;

  src = ../.;

  pnpmDeps = fetchPnpmDeps {
    inherit (finalAttrs) pname version src;
    inherit pnpm;
    pnpmWorkspaces = [ "." ];
    fetcherVersion = 5;
    hash = "sha256-QQwh0gXM0QCPvef7dkCznZszLcqOMkGdq/LzU5v0rZM=";
  };

  nativeBuildInputs = [
    nodejs_22
    pnpm
    pnpmConfigHook
    unzip
    patchelf
    autoPatchelfHook
    makeWrapper
    # sets up the GLib/GTK parts an Electron app expects (GSettings schemas, XDG_DATA_DIRS, ...)
    wrapGAppsHook3
  ];
  dontWrapGApps = true;

  buildInputs = [
    stdenv.cc.cc.lib
    gtk3
    nss
    nspr
    libxkbcommon
    alsa-lib
    libGL
    mesa
    libdrm
    libpulseaudio
    cups
    libx11
    libxscrnsaver
    expat
    libuuid
    dbus
  ];

  # the app brings its own ffmpeg and swiftshader libraries
  autoPatchelfIgnoreMissingDeps = [ "libffmpeg.so" ];

  # Note: the plugin host is patched for the store once in its own package and once more here (this
  # nixpkgs' autoPatchelfHook can only be switched off for the whole output). Harmless: the packaged
  # binary has a second RPATH and passes the project's end-to-end test as it is.

  env = {
    ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
    ELECTRON_OVERRIDE_DIST_PATH = "${electronDist}";
    npm_config_ignore_scripts = "true";
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
  };

  buildPhase = ''
    runHook preBuild

    # electron-builder's own helpers are ELF binaries looking for /lib64, which NixOS does not have
    for helper in node_modules/7zip-bin/linux/x64/7za node_modules/app-builder-bin/linux/x64/app-builder; do
      if [ -f "$helper" ]; then
        patchelf --set-interpreter ${stdenv.cc.bintools.dynamicLinker} "$helper" || true
      fi
    done

    # the plugin host is packaged from packages/plugin-host/dist (extraResources in package.json)
    ${lib.optionalString (pluginHost != null) ''
      echo "packaging the plugin host from ${pluginHost}"
      mkdir -p packages/plugin-host/dist
      cp -f ${pluginHost}/bin/ams-plugin-host packages/plugin-host/dist/
    ''}
    cd apps/desktop
    node ../../node_modules/electron-vite/bin/electron-vite.js build
    # --config.electronDist is what actually stops electron-builder from downloading the runtime
    # (the environment variable alone was not enough: app-builder tried to fetch it and failed).
    node ../../node_modules/electron-builder/cli.js --linux dir --publish never --projectDir . \
      --config.electronDist="${electronDist}"

    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall

    mkdir -p $out/lib/ai-music-studio
    cp -r ../../dist/linux-unpacked/. $out/lib/ai-music-studio/

    # LD_LIBRARY_PATH is *extended*, not replaced: the session's own path carries /run/opengl-driver/lib
    # on NixOS, and without it Chromium cannot dlopen libGL.so.1 at all ("eglInitialize OpenGL failed",
    # "Initialization of all EGL display types failed"). The store's own mesa/libglvnd deliberately stays
    # out of the list, because it replaces the EGL/GLES the app brings with it.
    #
    # The interpreter the setup assistant installs the AI engines with. It carries the libraries those
    # wheels need on NixOS (they are not on the loader path there) - and it carries them *here* instead of
    # in the app's own environment, because a store libEGL in there replaces the one the app brings.
    makeWrapper ${python311}/bin/python3.11 $out/libexec/python3 \
      --prefix LD_LIBRARY_PATH : "${lib.makeLibraryPath [ zlib stdenv.cc.cc.lib alsa-lib libx11 libGL ]}"

    makeWrapper $out/lib/ai-music-studio/${finalAttrs.pname} $out/bin/${finalAttrs.pname} \
      "''${gappsWrapperArgs[@]}" \
      --inherit-argv0 \
      --add-flags "--no-sandbox" \
      --prefix PATH : $out/libexec \
      --prefix LD_LIBRARY_PATH : "${lib.makeLibraryPath [ zlib stdenv.cc.cc.lib alsa-lib libx11 ]}"

    # so it can be started from the desktop menu (and with the session's own environment)
    install -Dm644 ${./ai-music-studio.desktop} $out/share/applications/ai-music-studio.desktop
    install -Dm644 ${../apps/desktop/resources/icon.png} \
      $out/share/icons/hicolor/512x512/apps/ai-music-studio.png

    runHook postInstall
  '';

  meta = {
    description = "Free, open-source AI music studio with local AI song and loop generation";
    homepage = "https://github.com/pierrecinema/ai-music-studio";
    license = lib.licenses.gpl3Only;
    platforms = [ "x86_64-linux" ];
    mainProgram = "ai-music-studio";
  };
})
