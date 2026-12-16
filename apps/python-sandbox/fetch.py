"""Fetch and verify the two build inputs for the offline runner."""
import hashlib
import io
import platform
import tarfile
import urllib.request
import zipfile
from pathlib import Path

root = Path("/assets")
root.mkdir()


def download(url, digest):
    with urllib.request.urlopen(url, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Unexpected build input checksum")
    return io.BytesIO(data)


python = download(
    "https://github.com/brettcannon/cpython-wasi-build/releases/download/v3.15.2/python-3.15.2-wasi_sdk-33.zip",
    "b8a63559c56760bbdc310dedb74fd69d10bcbafae26b705bea0ad353ad256888",
)
with zipfile.ZipFile(python) as archive:
    archive.extractall(root)
(root / "LICENSE").rename(root / "LICENSE.python")
arch = platform.machine()
hashes = {
    "x86_64": "662d75719d9619feb70f4b365592c195dc9f62adf9707d4c7f10b0feac938192",
    "aarch64": "b849d6f371f4affed3e2ad81183dfa0ce15db71e6fdf5f1c0c65f46cd0854ec7",
}
release = f"wasmtime-v48.0.11-{arch}-linux"
runtime = download(
    f"https://github.com/bytecodealliance/wasmtime/releases/download/v48.0.11/{release}.tar.xz",
    hashes[arch],
)
with tarfile.open(fileobj=runtime, mode="r:xz") as archive:
    for member, filename in [("wasmtime", "wasmtime"), ("LICENSE", "LICENSE.wasmtime")]:
        (root / filename).write_bytes(archive.extractfile(f"{release}/{member}").read())
(root / "wasmtime").chmod(0o755)
