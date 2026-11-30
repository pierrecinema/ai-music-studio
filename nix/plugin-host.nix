# The C++ plugin host (VST3 + VST2 through FST) built from source. The app packages the binary from
# packages/plugin-host/dist, so it is built here first and handed to nix/app.nix.
#
#   nix build .#plugin-host
{
  lib,
  stdenv,
  fetchzip,
  withTestPlugin ? false,
  cmake,
  ninja,
  pkg-config,
  autoPatchelfHook,
  freetype,
  fontconfig,
  libx11,
  libxrandr,
  libxinerama,
  libxcursor,
  libxcomposite,
  alsa-lib,
  libGL,
  xorgproto,
  gtk3,
}:

let
  juce = fetchzip {
    url = "https://github.com/juce-framework/JUCE/archive/refs/tags/7.0.12.tar.gz";
    hash = "sha256-/awe6D824ZjF17xjkt0wY7dcDuS/s8KKAv1UKHxF0FM=";
  };

  # FST gives the host the VST2 headers (JUCE reads them through it); it is optional in the CMakeLists
  fst = fetchzip {
    url = "https://git.iem.at/zmoelnig/FST/-/archive/647af068765b75867e3a28b4dd8991ab9ed47f7c/FST-647af068765b75867e3a28b4dd8991ab9ed47f7c.tar.gz";
    hash = "sha256-rg/bPGxw3Hs6ZwdkIwCFJGRCJ1XAxlpliqvvEsE7qcg=";
  };
in
stdenv.mkDerivation {
  pname = "ams-plugin-host";
  version = (lib.importJSON ../apps/desktop/package.json).version;

  src = ../packages/plugin-host;

  # the app's own derivation patches this binary for the store as well; doing it here too makes the
  # standalone package self-contained (no LD_LIBRARY_PATH from a shell needed)
  nativeBuildInputs = [ cmake ninja pkg-config autoPatchelfHook ];

  buildInputs = [
    freetype
    fontconfig
    libx11
    libxrandr
    libxinerama
    libxcursor
    libxcomposite
    alsa-lib
    libGL
    xorgproto
    gtk3
  ];

  cmakeFlags = [
    "-DJUCE_DIR=${juce}"
    "-DAMS_FST_DIR=${fst}"
  ] ++ lib.optional withTestPlugin "-DAMS_BUILD_TEST_PLUGIN=ON";

  # JUCE puts the program in <build>/AMSPluginHost_artefacts/Release
  installPhase = ''
    runHook preInstall
    install -Dm755 AMSPluginHost_artefacts/Release/ams-plugin-host $out/bin/ams-plugin-host
    ${lib.optionalString withTestPlugin ''
      # the three plugins the end-to-end test scans (see .github/workflows/build.yml)
      mkdir -p $out/lib/vst3
      cp -r AMSTestGain_artefacts/Release/VST3/*.vst3 \
            AMSTestSynth_artefacts/Release/VST3/*.vst3 \
            AMSTestArp_artefacts/Release/VST3/*.vst3 $out/lib/vst3/
    ''}
    runHook postInstall
  '';

  meta = {
    description = "AMusic Studio plugin host: hosts VST3 and VST2 plugins for the app";
    license = lib.licenses.gpl3Only;
    platforms = [ "x86_64-linux" ];
    mainProgram = "ams-plugin-host";
  };
}
