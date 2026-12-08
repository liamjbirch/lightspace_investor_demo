"""Exercise the three real caller functions without rerunning unrelated suites."""
import ast
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'deployment/original/rehearsal'))
from verifier_runtime import install_verifier, fixture_arguments, FIXTURE


class VerifierCallerTests(unittest.TestCase):
    def test_all_three_callers_execute_current_staged_verifier(self):
        for file in ['deployment/original/rehearsal/run.py',
                     'backend/tests/encrypted-database-recovery-acceptance.py',
                     'backend/tests/database-identity-acceptance.py']:
            with self.subTest(caller=file):
                tree = ast.parse((ROOT / file).read_text())
                fn = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == 'fixture')
                calls = []
                def docker(*args, **kwargs):
                    calls.append((args, kwargs))
                    return SimpleNamespace(stdout='PASS', returncode=0)
                scope = dict(docker=docker,fixture_arguments=fixture_arguments,app_name=None,
                             tools_name='tools',tools='tools',tool='tools',subnet='fd42:d0c0:1:2::',ip='fd42:d0c0:1:2::21')
                exec(compile(ast.Module(body=[fn],type_ignores=[]),file,'exec'),scope)
                for phase in ['verify-workflows','verify-expired-workflows','recovery']:
                    scope['fixture'](phase)
                    args,kwargs=calls[-1]
                    self.assertIn('NODE_PATH=/app/backend/node_modules',args)
                    self.assertEqual(args[-4:],('tools','node',FIXTURE,phase))
                    self.assertNotIn('/app/backend/tests/fixture.cjs',args)
                    self.assertGreaterEqual(kwargs['timeout'],600)
                # Each real script installs its pinned verifier before first workflow use.
                installs=[n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='install_verifier']
                self.assertEqual(len(installs),1)

    def test_installation_refuses_changed_runtime_copy(self):
        calls=[]
        def docker(*args,**kwargs):
            calls.append(args)
            return SimpleNamespace(stdout='{}')
        with self.assertRaisesRegex(AssertionError,'Verifier copy hash mismatch'):
            install_verifier(docker,'tools',ROOT)
        copies=[x for x in calls if x[0]=='cp']
        self.assertEqual(len(copies),2)
        self.assertTrue(all(x[-1].startswith('tools:/private/rehearsal/') for x in copies))

    def test_installation_records_hashes_of_actual_verifier_sources(self):
        expected={name:hashlib.sha256((ROOT/'deployment/original/rehearsal'/name).read_bytes()).hexdigest()
                  for name in ['fixture.cjs','workflow-verifier.cjs']}
        def docker(*args,**kwargs):return SimpleNamespace(stdout=json.dumps(expected))
        result=install_verifier(docker,'tools',ROOT)
        self.assertEqual(result['hashes'],expected)
        self.assertFalse(result['imageChanged'])


if __name__=='__main__':unittest.main()
