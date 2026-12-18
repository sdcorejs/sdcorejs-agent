"""Offline tests for the installed Markdown graph. No model or scanner calls."""
import hashlib
import os
import stat
import subprocess
import unittest
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory

from stage_rubric import project, stage


class ProjectionTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "skills"
        self.skill = self.root / "sdcorejs-sample"
        self.skill.mkdir(parents=True)
        self.refs = self.root / "_refs"
        self.refs.mkdir()
        self.manifest = self.skill / "SKILL.md"
        self.manifest.write_text("[Go](../_refs/a.md#start) and `../_refs/runtime.mjs`")
        self.a = self.refs / "a.md"
        self.a.write_text("[link](b.md)")
        (self.refs / "b.md").write_text("[cycle](a.md)")
        self.out = self.root.parent / "out"

    def test_cycle_preserves_content_anchor_and_runtime_paths(self):
        before = self.manifest.read_bytes()
        (self.refs / "unrelated.md").write_text("unreachable")
        docs, _ = project(self.skill)
        self.assertEqual(set(docs), {"SKILL.md", "_refs/a.md", "_refs/b.md"})
        self.assertEqual(docs["SKILL.md"], before.replace(b"](../", b"]("))
        self.assertEqual(docs["_refs/a.md"], self.a.read_bytes())
        self.assertEqual(self.manifest.read_bytes(), before)

    def test_follows_local_and_nested_links_once(self):
        local = self.skill / "references"
        local.mkdir()
        (local / "a.md").write_text("[other](../SKILL.md)")
        self.manifest.write_text("[A](references/a.md) [B](references/a.md#s)")
        self.assertEqual(set(project(self.skill)[0]), {"SKILL.md", "references/a.md"})

    def test_rejects_escape_even_when_file_exists(self):
        (self.root.parent / "secret.md").write_text("private")
        for href in ("../../secret.md", "%2e%2e/%2e%2e/secret.md", "../sdcorejs-sample/SKILL.md"):
            with self.subTest(href=href):
                self.a.write_text("[escape](" + href + ")")
                with self.assertRaises(ValueError):
                    project(self.skill)

    def test_never_rewrites_a_link_inside_an_example(self):
        self.manifest.write_text("`[example](../_refs/a.md)`")
        with self.assertRaises(ValueError):
            project(self.skill)

    def test_rejects_invalid_cross_root_mapping(self):
        self.manifest.write_text("[incorrect](_refs/a.md)")
        with self.assertRaises(ValueError):
            project(self.skill)

    def native_link(self, path, target, directory=False):
        try:
            path.symlink_to(target, target_is_directory=directory)
        except OSError as error:
            if os.name != "nt" or getattr(error, "winerror", None) != 1314:
                raise
            self.skipTest("Native symlink NOT_RUN: Windows lacks symlink privilege (1314)")

    def test_missing_reference_blocks_staging(self):
        self.a.unlink()
        with self.assertRaises(FileNotFoundError):
            stage(self.skill, self.out)
        self.assertFalse(self.out.exists())

    def test_rejects_symlink_and_missing_reference(self):
        self.a.unlink()
        with self.assertRaises(FileNotFoundError):
            project(self.skill)
        self.native_link(self.a, "b.md")
        with self.assertRaises(ValueError):
            project(self.skill)

    def test_rejects_symlinked_directory(self):
        self.refs.rename(self.root / "other")
        self.native_link(self.refs, "other", directory=True)
        with self.assertRaises(ValueError):
            project(self.skill)

    def test_rejects_hardlinked_markdown_before_staging(self):
        outside = self.root.parent / "outside.md"
        outside.write_text("fixture only")
        self.a.unlink()
        self.a.hardlink_to(outside)
        self.assertGreater(self.a.lstat().st_nlink, 1)
        with self.assertRaises(ValueError):
            stage(self.skill, self.out)
        self.assertFalse(self.out.exists())
        self.assertEqual(outside.read_text(), "fixture only")

    def test_rejects_different_opened_identity_before_staging(self):
        other = self.a.stat()
        with patch("stage_rubric.os.fstat", return_value=other):
            with self.assertRaisesRegex(ValueError, "Markdown input changed"):
                stage(self.skill, self.out)
        self.assertFalse(self.out.exists())

    @unittest.skipUnless(os.name == "nt", "Windows junction fixture")
    def test_rejects_junction_at_skill_or_shared_directory(self):
        for folder in (self.refs, self.skill):
            with self.subTest(folder=folder.name):
                target = self.root.parent / folder.name
                destination = self.out / folder.name
                folder.rename(target)
                # Create a genuine directory reparse point without elevation.
                subprocess.run(
                    ["node", "-e", "require('node:fs').symlinkSync(process.argv[1], process.argv[2], 'junction')",
                     str(target), str(folder)], check=True,
                )
                try:
                    self.assertTrue(folder.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)
                    with self.assertRaises(ValueError):
                        stage(self.skill, destination)
                    self.assertFalse(destination.exists())
                finally:
                    folder.rmdir()
                    target.rename(folder)

    def test_rejects_budget_overflow_without_partial_output(self):
        self.a.write_bytes(b"x" * (1024 * 1024 + 1))
        with self.assertRaises(ValueError):
            stage(self.skill, self.out)
        self.assertFalse(self.out.exists())

    def test_source_digest_identifies_the_manifest_read_for_projection(self):
        original = self.manifest.read_bytes()
        from stage_rubric import relocate

        def edit_after_read(data):
            self.manifest.write_text("different skill")
            return relocate(data)

        with patch("stage_rubric.relocate", side_effect=edit_after_read):
            receipt = stage(self.skill, self.out)
        self.assertEqual(receipt["source_sha256"], hashlib.sha256(original).hexdigest())

    def test_requires_fresh_destination_outside_pack(self):
        with self.assertRaises(ValueError):
            stage(self.skill, self.root / "out")
        stage(self.skill, self.out)
        with self.assertRaises(FileExistsError):
            stage(self.skill, self.out)

    def test_installed_pack_matches_evaluator_collector(self):
        from skillevaluator.validators.rubric_eval import _collect_supplementary_content
        pack = Path(__file__).resolve().parents[4] / "codex/skills"
        for name in ("angular", "cleanup", "design", "nextjs", "simplify"):
            src = pack / ("sdcorejs-" + name)
            dest = self.out / src.name
            with self.subTest(name=name):
                receipt = stage(src, dest)
                manifest = dest / "SKILL.md"
                collected = _collect_supplementary_content(
                    dest, manifest=manifest, skill_content=manifest.read_text()
                )["linked_markdown"]
                self.assertGreater(receipt["linked_files"], 0)
                self.assertEqual(set(collected), set(project(src)[0]) - {"SKILL.md"})
                for path, text in collected.items():
                    self.assertEqual(text.encode(), (dest / path).read_bytes())


if __name__ == "__main__":
    unittest.main()
