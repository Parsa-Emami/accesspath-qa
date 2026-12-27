import ast
import json
import re
import subprocess
import sys
from pathlib import Path

DEPENDENCY_MANIFESTS = re.compile(
    r"(?i)(pyproject\.toml|setup\.(py|cfg)|requirements.*\.(txt|in)|Pipfile(\.lock)?|"
    r"poetry\.lock|uv\.lock|pdm\.lock|package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|"
    r"go\.(mod|sum)|pom\.xml|Cargo\.(toml|lock)|Gemfile(\.lock)?|build\.gradle(\.kts)?|"
    r"gradle\.lockfile|composer\.(json|lock)|Dockerfile.*|Containerfile.*|.*\.whl)"
)
PINNED_ACTION = re.compile(r"^\s*(?:-\s*)?uses:\s+[-\w.]+/[-\w./]+@[0-9a-f]{40}\s*$")


JOURNEY_FILES = {Path("journeys/package.json"), Path("journeys/package-lock.json")}
REVIEWED = {
    "axe-core": ("4.14.1", "MPL-2.0",
                 "sha512-FHfa+lmNjQZfJz1q8wKqIDwC6DExcHt/pkjNQb09a3NPjCKg2rhu5qb2S4r76ASyFNNtuFooJpZe37OgudVGtQ=="),
    "playwright-core": ("1.66.1", "Apache-2.0",
                        "sha512-lP5efAl+gYWinAxY57w9Nmrx84KG5xTxwNkMp+wygEFVXHLLjSIoVqRqW0DgJlLcTdr4qOKjyiyMb3tLHxJBAg=="),
}


def journey_lock_verified(manifest, lock):
    versions = {name: details[0] for name, details in REVIEWED.items()}
    packages = lock.get("packages", {})
    if not isinstance(packages, dict) or not {"name", "engines"}.issubset(manifest):
        return False
    if (manifest.get("private") is not True
            or set(manifest) - {"name", "private", "type", "engines", "scripts", "devDependencies"}
            or manifest.get("devDependencies") != versions
            or lock.get("lockfileVersion") != 3
            or set(packages) != {""} | {"node_modules/" + name for name in REVIEWED}
            or packages[""] != {key: manifest[key] for key in ("name", "engines", "devDependencies")}):
        return False
    for name, (version, license_id, integrity) in REVIEWED.items():
        row = packages["node_modules/" + name]
        expected = {
            "version": version, "dev": True, "license": license_id, "integrity": integrity,
            "resolved": f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz",
        }
        if name == "playwright-core":
            expected["bin"] = {"playwright-core": "cli.js"}
        if {key: value for key, value in row.items() if key != "engines"} != expected:
            return False
    return True


def tracked_files():
    result = subprocess.run(["git", "ls-files", "-z"], check=True, capture_output=True, text=True)
    return [Path(name) for name in result.stdout.split("\0") if name]


def main():
    paths = tracked_files()
    first_party = {path.stem for path in paths if len(path.parts) == 1 and path.suffix == ".py"}
    allowed = sys.stdlib_module_names | first_party
    errors = []
    if not JOURNEY_FILES.issubset(paths) or not journey_lock_verified(
        json.loads(Path("journeys/package.json").read_text(encoding="utf-8")),
        json.loads(Path("journeys/package-lock.json").read_text(encoding="utf-8")),
    ):
        errors.append("Review the Playwright and axe-core development pins and lockfile.")
    for path in paths:
        if DEPENDENCY_MANIFESTS.fullmatch(path.name) and path not in JOURNEY_FILES:
            errors.append(f"{path}: review the dependency and add lockfile-based advisory scanning")
        if path.suffix == ".py":
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"), filename=str(path))):
                if isinstance(node, ast.Import):
                    names = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom) and node.level == 0:
                    names = [node.module]
                else:
                    continue
                for name in names:
                    if (name and name.partition(".")[0] not in allowed
                            and Path(*name.split(".")).with_suffix(".py") not in paths):
                        errors.append(f"{path}:{node.lineno}: unreviewed dependency {name}")
        if path.parent.as_posix() == ".github/workflows":
            for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                if re.match(r"^\s*(?:-\s*)?uses\s*:", line) and not PINNED_ACTION.fullmatch(line):
                    errors.append(f"{path}:{number}: an action must be pinned to a full commit SHA")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Python uses the standard library. Browser tool pins and workflow action references verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
