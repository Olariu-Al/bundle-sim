# Records docs/demo.mp4 + docs/demo.gif from live 1Claw calls: vhs docs/demo.tape
Output docs/demo.mp4
Output docs/demo.gif
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 20
Set TypingSpeed 25ms
Set Theme "Catppuccin Mocha"

Hide
Type `export PS1='> ' && set -a && . ./.env && set +a && clear` Enter
Show

Type "# bundle-sim: dry-run a DeFi bundle with 1Claw simulate-bundle, zero signatures" Enter
Sleep 1s
Type "# an agent wants to swap WETH -> USDC on Base Sepolia: approve, then swap" Enter
Type "npm run -s sim" Enter
Wait@30s
Sleep 3s
Type "# the swap would revert: the HSM wallet holds no WETH. Caught before signing." Enter
Sleep 1s
Type "clear" Enter
Type "# add a wrap step first; each step runs on the state the last one left" Enter
Type "npm run -s sim -- --wrap; echo exit=$?" Enter
Wait@30s
Sleep 3s
Type "# all 3 steps pass, gas per step. Nothing was signed or broadcast." Enter
Sleep 4s
