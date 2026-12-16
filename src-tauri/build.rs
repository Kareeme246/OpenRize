use std::collections::HashMap;
use std::env;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;

use sha2::{Digest, Sha256};

type BuildResult<T = ()> = Result<T, Box<dyn std::error::Error>>;

trait Context<T> {
    fn context(self, what: &str) -> BuildResult<T>;
}

impl<T, E: std::fmt::Display> Context<T> for Result<T, E> {
    fn context(self, what: &str) -> BuildResult<T> {
        self.map_err(|error| format!("{what}: {error}").into())
    }
}

impl<T> Context<T> for Option<T> {
    fn context(self, what: &str) -> BuildResult<T> {
        self.ok_or_else(|| what.into())
    }
}

fn env_path(name: &str) -> BuildResult<PathBuf> {
    Ok(PathBuf::from(env::var_os(name).context(name)?))
}

fn main() -> BuildResult {
    println!("cargo:rustc-env=OPENRIZE_EMBEDDER_FILE={}", EMBEDDER.file);
    println!("cargo:rustc-env=OPENRIZE_EMBEDDER_TAG={}", EMBEDDER.tag());

    let os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if os == "macos" {
        build_ml_sidecar()?;
    }
    if os == "macos" || os == "windows" {
        build_cli_sidecar()?;
        stage_llama_server()?;
        stage_embedder()?;
    }
    tauri_build::build();
    Ok(())
}

fn build_cli_sidecar() -> BuildResult {
    println!("cargo:rerun-if-changed=cli/Cargo.toml");
    println!("cargo:rerun-if-changed=cli/src");
    println!("cargo:rerun-if-changed=core/Cargo.toml");
    println!("cargo:rerun-if-changed=core/src");
    let manifest = env_path("CARGO_MANIFEST_DIR")?;
    let target = env::var("TARGET").context("TARGET")?;
    let output = env_path("OUT_DIR")?.join("cli-target");
    let status = Command::new(env_path("CARGO")?)
        .args([
            "build",
            "--locked",
            "--release",
            "--package",
            "openrize-cli",
            "--target",
        ])
        .arg(&target)
        .arg("--manifest-path")
        .arg(manifest.join("cli/Cargo.toml"))
        .arg("--target-dir")
        .arg(&output)
        .env_remove("RUSTC_WORKSPACE_WRAPPER")
        .status()
        .context("could not build the CLI sidecar")?;
    if !status.success() {
        return Err(format!("CLI sidecar build failed: {status}").into());
    }
    let suffix = if target.contains("windows") {
        ".exe"
    } else {
        ""
    };
    let built = output.join(&target).join(format!("release/rize{suffix}"));
    let staged = manifest
        .join("binaries")
        .join(format!("rize-{target}{suffix}"));
    if !matches!((fs::read(&built), fs::read(&staged)), (Ok(a), Ok(b)) if a == b) {
        fs::create_dir_all(staged.parent().context("binaries dir")?).context("binaries dir")?;
        fs::copy(built, &staged).context("could not stage the CLI sidecar")?;
    }
    Ok(())
}

fn build_ml_sidecar() -> BuildResult {
    println!("cargo:rerun-if-changed=swift/Package.swift");
    println!("cargo:rerun-if-changed=swift/Sources");

    let manifest_dir = env_path("CARGO_MANIFEST_DIR")?;
    let package = manifest_dir.join("swift");
    let target = env::var("TARGET").context("TARGET")?;
    let arch = if target.starts_with("x86_64") {
        "x86_64"
    } else {
        "arm64"
    };
    let args = [
        "build",
        "-c",
        "release",
        "--arch",
        arch,
        "--product",
        "openrize-ml",
        "--package-path",
    ];

    let status = Command::new("swift")
        .args(args)
        .arg(&package)
        .status()
        .context("could not run `swift build` for the ML sidecar")?;
    if !status.success() {
        return Err(format!(
            "`swift build` for the ML sidecar failed ({status}). It needs Xcode 26+ \
             (the Foundation Models SDK); see src-tauri/swift/."
        )
        .into());
    }

    let output = Command::new("swift")
        .args(args)
        .arg(&package)
        .arg("--show-bin-path")
        .output()
        .context("could not ask swift for the sidecar bin path")?;
    let bin_dir = String::from_utf8(output.stdout).context("utf-8 bin path")?;
    let built = Path::new(bin_dir.trim()).join("openrize-ml");

    let staged = manifest_dir
        .join("binaries")
        .join(format!("openrize-ml-{target}"));
    let unchanged = matches!(
        (fs::read(&built), fs::read(&staged)),
        (Ok(fresh), Ok(current)) if fresh == current
    );
    if !unchanged {
        fs::create_dir_all(staged.parent().context("binaries dir")?)
            .context("could not create src-tauri/binaries")?;
        fs::copy(&built, &staged).context(&format!(
            "could not stage the ML sidecar at {}",
            staged.display()
        ))?;
    }
    Ok(())
}

// See docs/adr/0012-bundled-ai-runtime.md
const LLAMA_BUILD: &str = "b11146";
// See docs/adr/0011-build-script.md
const STAGE_REVISION: &str = "2";

struct LlamaAsset {
    file: &'static str,
    sha256: &'static str,
}

const LLAMA_MACOS_ARM64: LlamaAsset = LlamaAsset {
    file: "llama-b11146-bin-macos-arm64.tar.gz",
    sha256: "1ad3f9eff80edb9dbef4259ad564d1720612ef7eea48fa4afed0e54f5f3d5711",
};
const LLAMA_WINDOWS_VULKAN_X64: LlamaAsset = LlamaAsset {
    file: "llama-b11146-bin-win-vulkan-x64.zip",
    sha256: "55a378aa095b466979d85075234f66d7655c7a7483222af0c006c0e55b4d7bd6",
};

const LLAMA_MACOS_DYLIBS: [&str; 10] = [
    "libllama-server-impl.dylib",
    "libllama-common.0.dylib",
    "libmtmd.0.dylib",
    "libllama.0.dylib",
    "libggml.0.dylib",
    "libggml-cpu.0.dylib",
    "libggml-blas.0.dylib",
    "libggml-metal.0.dylib",
    "libggml-rpc.0.dylib",
    "libggml-base.0.dylib",
];
const LLAMA_WINDOWS_DLLS: [&str; 6] = [
    "llama-server-impl.dll",
    "llama-common.dll",
    "llama.dll",
    "mtmd.dll",
    "libomp.dll",
    "ggml.dll",
];

fn stage_llama_server() -> BuildResult {
    println!("cargo:rerun-if-changed=llama.cpp-LICENSE");
    let manifest = env_path("CARGO_MANIFEST_DIR")?;
    let target = env::var("TARGET").context("TARGET")?;
    let (asset, windows) = if target == "aarch64-apple-darwin" {
        (&LLAMA_MACOS_ARM64, false)
    } else if target.starts_with("x86_64-pc-windows") {
        (&LLAMA_WINDOWS_VULKAN_X64, true)
    } else {
        return Err(
            format!("no bundled llama.cpp {LLAMA_BUILD} runtime for target {target}").into(),
        );
    };
    let binaries = manifest.join("binaries");
    let runtime = binaries.join(if windows {
        "llama-runtime-windows"
    } else {
        "llama-runtime-macos"
    });
    let server = binaries.join(format!(
        "llama-server-{target}{}",
        if windows { ".exe" } else { "" }
    ));
    let stamp_path = runtime.with_extension("stamp");
    println!("cargo:rerun-if-changed={}", stamp_path.display());
    let stamp = format!("{LLAMA_BUILD} {} {STAGE_REVISION}", asset.sha256);
    let current = fs::read_to_string(&stamp_path).is_ok_and(|s| s == stamp)
        && server.exists()
        && runtime.is_dir();
    if !current {
        let archive = fetch_llama_archive(&binaries.join("llama-cache"), asset)?;
        let _ = fs::remove_file(&stamp_path);
        let _ = fs::remove_dir_all(&runtime);
        fs::create_dir_all(&runtime).context("could not create the llama runtime dir")?;
        fs::copy(
            manifest.join("llama.cpp-LICENSE"),
            runtime.join("llama.cpp-LICENSE"),
        )
        .context("could not stage the llama.cpp license")?;
        if windows {
            stage_llama_windows(&archive, &runtime, &server)?;
        } else {
            stage_llama_macos(&archive, &runtime, &server)?;
        }
        fs::write(&stamp_path, stamp).context("could not write the llama runtime stamp")?;
    }
    if !windows {
        let out_dir = env_path("OUT_DIR")?;
        let profile_dir = out_dir.ancestors().nth(3).context("target profile dir")?;
        for entry in fs::read_dir(&runtime).context("llama runtime dir")? {
            let entry = entry.context("llama runtime entry")?;
            if entry.path().extension().is_some_and(|e| e == "dylib") {
                copy_if_changed(&entry.path(), &profile_dir.join(entry.file_name()))?;
            }
        }
    }
    Ok(())
}

fn copy_if_changed(from: &Path, to: &Path) -> BuildResult {
    if !matches!((fs::read(from), fs::read(to)), (Ok(a), Ok(b)) if a == b) {
        fs::copy(from, to).context(&format!("could not copy {}", from.display()))?;
    }
    Ok(())
}

struct EmbedderAsset {
    id: &'static str,
    revision: u32,
    file: &'static str,
    url: &'static str,
    sha256: &'static str,
}

const EMBEDDER: EmbedderAsset = EmbedderAsset {
    id: "bge-small-en-v1.5",
    revision: 1,
    file: "bge-small-en-v1.5-q8_0.gguf",
    url: "https://huggingface.co/ggml-org/bge-small-en-v1.5-Q8_0-GGUF/resolve/\
          f2068edd9b54f2a369549ccc71f70ed273a2a801/bge-small-en-v1.5-q8_0.gguf",
    sha256: "f046db1dc724cf4f6f0a0c5917e922823b73eb1d27b8f9a9c2797f7866974804",
};

impl EmbedderAsset {
    fn tag(&self) -> String {
        format!("{}@r{}-{}", self.id, self.revision, &self.sha256[..8])
    }
}

fn stage_embedder() -> BuildResult {
    let manifest = env_path("CARGO_MANIFEST_DIR")?;
    let models = manifest.join("binaries/models");
    let staged = models.join(EMBEDDER.file);
    println!("cargo:rerun-if-changed={}", staged.display());
    if sha256_hex(&staged).as_deref() == Some(EMBEDDER.sha256) {
        return Ok(());
    }
    let verified = fetch_verified(
        &manifest.join("binaries/llama-cache"),
        EMBEDDER.file,
        EMBEDDER.url,
        EMBEDDER.sha256,
    )?;
    fs::create_dir_all(&models).context("could not create binaries/models")?;
    copy_if_changed(&verified, &staged)
}

fn fetch_llama_archive(cache: &Path, asset: &LlamaAsset) -> BuildResult<PathBuf> {
    let url = format!(
        "https://github.com/ggml-org/llama.cpp/releases/download/{LLAMA_BUILD}/{}",
        asset.file
    );
    fetch_verified(cache, asset.file, &url, asset.sha256)
}

fn fetch_verified(cache: &Path, file: &str, url: &str, sha256: &str) -> BuildResult<PathBuf> {
    let path = cache.join(file);
    if sha256_hex(&path).as_deref() == Some(sha256) {
        return Ok(path);
    }
    fs::create_dir_all(cache).context("could not create binaries/llama-cache")?;
    let part = cache.join(format!("{file}.part"));
    let status = Command::new("curl")
        .args(["--fail", "--silent", "--show-error", "--location"])
        .args(["--retry", "3", "--output"])
        .arg(&part)
        .arg(url)
        .status()
        .context(&format!("could not run curl to fetch {url}"))?;
    if !status.success() {
        return Err(format!("downloading {url} failed: {status}").into());
    }
    let actual = sha256_hex(&part);
    if actual.as_deref() != Some(sha256) {
        let _ = fs::remove_file(&part);
        return Err(format!(
            "{url} has SHA-256 {actual:?}, expected {sha256}; refusing to bundle it"
        )
        .into());
    }
    fs::rename(&part, &path).context("could not cache the download")?;
    Ok(path)
}

fn sha256_hex(path: &Path) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1 << 16];
    loop {
        let read = file.read(&mut buffer).ok()?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Some(
        hasher
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect(),
    )
}

#[cfg(unix)]
fn make_executable(path: &Path) -> BuildResult {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).context("chmod")
}

#[cfg(not(unix))]
fn make_executable(_: &Path) -> BuildResult {
    Ok(())
}

fn stage_llama_macos(archive: &Path, runtime: &Path, server: &Path) -> BuildResult {
    let mut files: HashMap<String, Vec<u8>> = HashMap::new();
    let mut links: HashMap<String, String> = HashMap::new();
    let decoder = flate2::read::GzDecoder::new(File::open(archive).context("llama archive")?);
    for entry in tar::Archive::new(decoder)
        .entries()
        .context("llama archive entries")?
    {
        let mut entry = entry.context("llama archive entry")?;
        let Some(name) = entry
            .path()
            .ok()
            .and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
        else {
            continue;
        };
        if !(name.ends_with(".dylib") || name == "llama-server") {
            continue;
        }
        if entry.header().entry_type().is_symlink() {
            if let Some(link) = entry.link_name().ok().flatten() {
                let link = link.file_name().map(|n| n.to_string_lossy().into_owned());
                links.extend(link.map(|l| (name, l)));
            }
        } else if entry.header().entry_type().is_file() {
            let mut bytes = Vec::new();
            entry
                .read_to_end(&mut bytes)
                .context("llama archive file")?;
            files.insert(name, bytes);
        }
    }
    let resolve = |name: &str| -> BuildResult<Vec<u8>> {
        let mut current = name.to_string();
        for _ in 0..4 {
            if let Some(bytes) = files.get(&current) {
                return Ok(bytes.clone());
            }
            match links.get(&current) {
                Some(next) => current = next.clone(),
                None => break,
            }
        }
        Err(format!("llama.cpp {LLAMA_BUILD} archive has no {name}").into())
    };

    for name in LLAMA_MACOS_DYLIBS {
        let path = runtime.join(name);
        fs::write(&path, resolve(name)?).context("could not stage a llama dylib")?;
        make_executable(&path)?;
    }

    fs::write(server, resolve("llama-server")?).context("could not stage llama-server")?;
    make_executable(server)?;
    run_tool(
        "install_name_tool",
        &[
            "-add_rpath".as_ref(),
            "@executable_path/../Frameworks".as_ref(),
            server.as_os_str(),
        ],
    )?;
    run_tool(
        "codesign",
        &[
            "--force".as_ref(),
            "--sign".as_ref(),
            "-".as_ref(),
            server.as_os_str(),
        ],
    )
}

fn run_tool(tool: &str, args: &[&std::ffi::OsStr]) -> BuildResult {
    let status = Command::new(tool)
        .args(args)
        .status()
        .context(&format!("could not run {tool}"))?;
    if !status.success() {
        return Err(format!("{tool} failed: {status}").into());
    }
    Ok(())
}

fn stage_llama_windows(archive: &Path, runtime: &Path, server: &Path) -> BuildResult {
    let mut zip = zip::ZipArchive::new(File::open(archive).context("llama archive")?)
        .context("llama archive is not a zip")?;
    let mut found = Vec::new();
    for index in 0..zip.len() {
        let mut file = zip.by_index(index).context("llama archive entry")?;
        let name = file
            .name()
            .context("llama archive entry name")?
            .into_owned();
        let is_backend = name.starts_with("ggml-")
            && name.ends_with(".dll")
            && (name == "ggml-base.dll"
                || name == "ggml-rpc.dll"
                || name == "ggml-vulkan.dll"
                || name.starts_with("ggml-cpu-"));
        let destination = if name == "llama-server.exe" {
            server.to_path_buf()
        } else if name == "LICENSE-LLVM-OpenMP"
            || is_backend
            || LLAMA_WINDOWS_DLLS.contains(&name.as_str())
        {
            runtime.join(&name)
        } else {
            continue;
        };
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes).context("llama archive file")?;
        fs::write(&destination, bytes).context("could not stage a llama file")?;
        found.push(name);
    }
    let required = LLAMA_WINDOWS_DLLS.iter().copied().chain([
        "llama-server.exe",
        "ggml-base.dll",
        "ggml-vulkan.dll",
    ]);
    for name in required {
        if !found.iter().any(|f| f == name) {
            return Err(format!("llama.cpp {LLAMA_BUILD} archive has no {name}").into());
        }
    }
    if !found.iter().any(|f| f.starts_with("ggml-cpu-")) {
        return Err(format!("llama.cpp {LLAMA_BUILD} archive has no CPU backend").into());
    }
    Ok(())
}
