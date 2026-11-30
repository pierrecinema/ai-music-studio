# The launcher the studio actually runs in: the from-source build inside a curated FHS environment.
#
# Why not run the package directly: the package starts with the environment of whoever calls it, and on a
# machine whose session carries a hand-made loader path (several libglvnd/EGL copies, two libX11 versions)
# Chromium's start-up dies there before it prints anything. The same app inside this environment starts
# normally, which is the mechanism the AppImage wrapper (appimageTools.wrapType2) already uses.
{
  lib,
  buildFHSEnv,
  ai-music-studio,
  gtk3,
  nss,
  nspr,
  libxkbcommon,
  alsa-lib,
  libGL,
  libglvnd,
  mesa,
  libdrm,
  libpulseaudio,
  cups,
  libx11,
}:

buildFHSEnv {
  name = "ai-music-studio";
  targetPkgs = pkgs: [
    ai-music-studio
    pkgs.gtk3
    pkgs.nss
    pkgs.nspr
    pkgs.libxkbcommon
    pkgs.alsa-lib
    pkgs.libGL
    pkgs.libglvnd
    pkgs.mesa
    pkgs.libdrm
    pkgs.libpulseaudio
    pkgs.cups
    pkgs.libx11
  ];
  runScript = "ai-music-studio";
  meta = {
    description = "Free, open-source AI music studio with local AI song and loop generation";
    homepage = "https://github.com/pierrecinema/ai-music-studio";
    license = lib.licenses.gpl3Only;
    platforms = [ "x86_64-linux" ];
    mainProgram = "ai-music-studio";
  };
}
