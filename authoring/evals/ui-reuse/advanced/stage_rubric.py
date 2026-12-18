"""Stage a Markdown-only diagnostic for an installed Codex skill. Never a release input."""
import argparse
import hashlib
import json
import os
import posixpath
import re
import stat
from pathlib import Path

from skillevaluator.validators.markdown import markdown_link_targets, normalized_local_path


LIMIT = 1024 * 1024
# Only the installed pack's direct relative Markdown links need relocation.
SHARED = re.compile(rb"(\]\()\.\./(?=_refs/[^\s)#?]+\.md(?:[)#?]))")


def checked_entry(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError(f"Redirect in Markdown graph: {path}")
    return info


def read_doc(base, relative, remaining):
    path = base
    name = Path(relative)
    if not name.parts or name.anchor or ".." in name.parts:
        raise ValueError("Expected a relative document within the selected root")
    for part in name.parts:
        path /= part
        info = checked_entry(path)
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > remaining:
        raise ValueError(f"Oversized, linked or non-regular input: {path}")
    with path.open("rb") as stream:
        opened = os.fstat(stream.fileno())
        if not os.path.samestat(info, opened) or opened.st_nlink != 1:
            raise ValueError(f"Markdown input changed: {path}")
        data = stream.read(remaining + 1)
    if len(data) > remaining:
        raise ValueError(f"Markdown budget exceeded at {path}")
    return data


def links(data):
    for href in markdown_link_targets(data.decode("utf-8")):
        local = normalized_local_path(href, reject_anchors=True)
        if local and local.lower().endswith((".md", ".markdown")):
            yield local


def relocate(data):
    targets = list(links(data))
    if any(name.startswith("_refs/") for name in targets):
        raise ValueError("Pack resources must be relative to the installed skill")
    mapped, count = SHARED.subn(rb"\1", data)
    expected = [name[3:] if name.startswith("../_refs/") else name for name in targets]
    if count != sum(a != b for a, b in zip(targets, expected)) or list(links(mapped)) != expected:
        raise ValueError("Ambiguous relocation in SKILL.md")
    return mapped


def project(skill):
    """Follow the same local Markdown links as SkillEvaluator 1.4.0."""
    if not re.fullmatch(r"sdcorejs-[a-z0-9-]+", skill.name) or not stat.S_ISDIR(checked_entry(skill).st_mode):
        raise ValueError("Expected an installed SDCoreJS directory")
    checked_entry(skill.parent)
    source = read_doc(skill, "SKILL.md", LIMIT)
    docs = {}
    pending = ["SKILL.md"]
    remaining = LIMIT
    while pending:
        name = pending.pop()
        if name in docs:
            continue
        if len(docs) >= 257:
            raise ValueError("More than 256 linked Markdown files")
        if name == "SKILL.md":
            body = relocate(source)
        else:
            if not name.startswith(("_refs/", "references/")):
                raise ValueError(f"Link outside the allowed document roots: {name}")
            base = skill.parent if name.startswith("_refs/") else skill
            body = read_doc(base, name, remaining)
            remaining -= len(body)
        docs[name] = body
        for local in links(body):
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), local))
            if name != "SKILL.md" and (name.startswith("_refs/") != target.startswith("_refs/")):
                raise ValueError(f"Cross-root dependency: {name} -> {target}")
            pending.append(target)
    return docs, hashlib.sha256(source).hexdigest()


def stage(skill, dest):
    if dest.resolve().is_relative_to(skill.parent.resolve()):
        raise ValueError("Choose a fresh destination outside the installed pack")
    docs, source_sha256 = project(skill)
    dest.mkdir(parents=True, exist_ok=False, mode=0o700)
    digest = hashlib.sha256()
    for name, data in sorted(docs.items()):
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            stream.write(data)
        digest.update(f"{hashlib.sha256(data).hexdigest()}  {name}\n".encode())
    return {
        "scope": "derived Markdown rubric only",
        "skill": skill.name,
        "source_sha256": source_sha256,
        "projection_sha256": digest.hexdigest(),
        "linked_files": len(docs) - 1,
        "linked_bytes": sum(map(len, docs.values())) - len(docs["SKILL.md"]),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("skill", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    print(json.dumps(stage(args.skill, args.destination)))
