{
  description = "AI Music Studio for NixOS: nix build .# builds the studio and its VST plugin host from source (no libfuse.so.2, no /lib64 needed)";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" ];
      packageVersion = (builtins.fromJSON (builtins.readFile ./apps/desktop/package.json)).version;
      forEachSystem = f: nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
    in
    {
      packages = forEachSystem (pkgs:
        let
          pluginHost = pkgs.callPackage ./nix/plugin-host.nix { };
        in
        {
        # nix build .#   ->  ./result/bin/ai-music-studio
        # Built from source: no release, no dist/, no FUSE, no /lib64 (see nix/app.nix).
        inherit pluginHost;
        plugin-host = pluginHost;      # the same, with the name one would type
        ai-music-studio = pkgs.callPackage ./nix/app.nix {
          inherit pluginHost;
          pnpm = pkgs.callPackage ./nix/pnpm.nix { };
        };

        # Wrapping the *released* AppImage instead (a user who wants the shipped binary):
        #   nix build .#ai-music-studio-appimage     (needs the release's hash in nix/appimage.nix)
        # and a locally built one is wrapped by hand, see nix/run-local-appimage.sh.
        ai-music-studio-appimage = pkgs.callPackage ./nix/appimage.nix {
          version = packageVersion;
          # A locally built AppImage cannot be named here: the source of a flake is what Git tracks, and
          # dist/ is ignored. Without it the released asset of `version` is fetched (then fill in `hash`
          # in nix/appimage.nix: nix-prefetch-url <url>). For a local build use:
          #   nix build --impure --expr '((builtins.getFlake (toString ./.))
          #     .packages.x86_64-linux.ai-music-studio).override { localAppImage = /abs/path/AIMusicStudio-<version>.AppImage; }'
          localAppImage = null;
        };
        # what `nix build .#` and `nix run .#` give: the studio inside a curated environment, which is
        # what works on machines whose session carries a hand-made loader path (see nix/launcher.nix)
        ai-music-studio-wrapped = pkgs.callPackage ./nix/launcher.nix {
          inherit (self.packages.${pkgs.stdenv.hostPlatform.system}) ai-music-studio;
        };
        default = self.packages.${pkgs.stdenv.hostPlatform.system}.ai-music-studio-wrapped;
      });

      devShells = forEachSystem (pkgs: {
        # nix develop — everything the project needs (see CLAUDE.md, "Checks")
        default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_22 python311 cmake ninja pkg-config gcc
            (callPackage ./nix/pnpm.nix { })
            freetype fontconfig libx11 libxrandr libxinerama libxcursor libxcomposite
            alsa-lib libGL xorgproto gtk3
            zlib stdenv.cc.cc.lib
          ];
          shellHook = ''
            echo "AI Music Studio — dev shell"
            echo "  build and test:  pnpm install && (cd apps/desktop && pnpm typecheck && pnpm test)"
            echo "  the backend:     (cd apps/server && python -m pytest tests/ -q)"
            echo "  AppImage:        (cd apps/desktop && node ../../node_modules/electron-vite/bin/electron-vite.js build)"
            echo "                   node node_modules/electron-builder/cli.js --linux AppImage --publish never --projectDir apps/desktop"
            echo "  run it here:     nix build .# && ./result/bin/ai-music-studio"
            # The AI engines' pip wheels need these on the loader path on NixOS. GL deliberately stays out:
            # a store libEGL in here replaces the one an Electron app brings with it.
            export LD_LIBRARY_PATH="${pkgs.zlib}/lib:${pkgs.stdenv.cc.cc.lib}/lib:${pkgs.alsa-lib}/lib:${pkgs.libx11}/lib''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
          '';
        };
      });
    };
}
