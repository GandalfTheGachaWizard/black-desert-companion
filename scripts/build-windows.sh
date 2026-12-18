#!/bin/sh
# Windows .exe from Linux (needs: rustup target add x86_64-pc-windows-msvc; cargo install cargo-xwin; clang + lld).
# --remap-path-prefix keeps local build paths (your home directory / username) out of the binary.
# Output: release/Black Desert Companion.exe (single file; needs the Edge WebView2 runtime, built into Windows 10/11).
set -e
cd "$(dirname "$0")/.."
export XWIN_ACCEPT_LICENSE=1
export CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS="--remap-path-prefix=$HOME=~ --remap-path-prefix=$PWD=."
pnpm tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
mkdir -p release
cp src-tauri/target/x86_64-pc-windows-msvc/release/black-desert-companion.exe "release/Black Desert Companion.exe"
echo "release/Black Desert Companion.exe"
