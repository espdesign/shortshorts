{
  description = "ShortShorts: escalating, never-blocking friction for YouTube Shorts, as a userscript";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      pkgsFor = system: nixpkgs.legacyPackages.${system};
    in
    {
      packages = forAllSystems (system:
        let
          pkgs = pkgsFor system;
        in
        {
          default = pkgs.stdenv.mkDerivation {
            pname = "shortshorts";
            version = "0.1.0";

            # Only the sources the build and tests need, so unrelated files do
            # not cause rebuilds and local tool shims stay out of the store.
            src = pkgs.lib.cleanSourceWith {
              src = ./.;
              filter = path: type:
                let
                  name = baseNameOf path;
                in
                !(builtins.elem name [ ".git" ".tools" "dist" "result" "node_modules" ]);
            };

            nativeBuildInputs = [ pkgs.nodejs ];
            dontConfigure = true;

            buildPhase = ''
              runHook preBuild
              node scripts/build.mjs
              runHook postBuild
            '';

            doCheck = true;
            checkPhase = ''
              runHook preCheck
              node --test test/*.test.js
              node --check dist/shortshorts.user.js
              runHook postCheck
            '';

            installPhase = ''
              runHook preInstall
              mkdir -p $out/share
              cp dist/shortshorts.user.js $out/share/shortshorts.user.js
              runHook postInstall
            '';

            meta = {
              description = "Userscript that adds escalating friction to YouTube Shorts scroll loops";
              platforms = pkgs.lib.platforms.all;
            };
          };
        });

      devShells = forAllSystems (system:
        let
          pkgs = pkgsFor system;
        in
        {
          default = pkgs.mkShell {
            packages = [ pkgs.nodejs ];
            shellHook = ''
              echo "shortshorts dev shell (node $(node --version))"
              echo "  build: node scripts/build.mjs"
              echo "  test:  node --test test/*.test.js"
            '';
          };
        });
    };
}
