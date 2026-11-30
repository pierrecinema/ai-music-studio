# The pnpm the project pins (CI and pnpm-lock.yaml are 9.15.9).
#
# nixpkgs marks every pnpm up to 10.34.0 as insecure (CVE-2026-...), which would force everybody into
# `permittedInsecurePackages` just to build the app. This is that very version, built from the npm tarball -
# the same source and the same hash nixpkgs uses, only without the marking.
{
  lib,
  stdenvNoCC,
  fetchurl,
  nodejs_22,
  makeWrapper,
}:
stdenvNoCC.mkDerivation (finalAttrs: {
  pname = "pnpm";
  version = "9.15.9";

  src = fetchurl {
    url = "https://registry.npmjs.org/pnpm/-/pnpm-${finalAttrs.version}.tgz";
    hash = "sha256-z4anrXZEBjldQoam0J1zBxFyCsxtk+nc6ax6xNxKKKc=";
  };

  nativeBuildInputs = [ nodejs_22 makeWrapper ];
  dontBuild = true;

  installPhase = ''
    runHook preInstall
    install -d $out/{bin,libexec}
    cp -R . $out/libexec/pnpm
    # pnpm.cjs starts with "#!/usr/bin/env node", which NixOS does not have: patch it and hand the command a
    # wrapper as well, otherwise it dies with "bad interpreter"
    patchShebangs $out/libexec/pnpm/bin
    makeWrapper ${nodejs_22}/bin/node $out/bin/pnpm --add-flags $out/libexec/pnpm/bin/pnpm.cjs
    runHook postInstall
  '';

  # fetchPnpmDeps expects these two from a pnpm package (nixpkgs' own pnpm carries them)
  passthru."nodejs-slim" = nodejs_22;

  meta.description = "Fast, disk space efficient package manager (the version the project pins)";
})
