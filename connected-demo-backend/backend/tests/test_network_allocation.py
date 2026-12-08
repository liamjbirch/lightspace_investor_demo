"""No Docker writes: explicit allocation safety and three caller entrypoints."""
import ast
import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'deployment/original/rehearsal'))
from network_allocation import NetworkAllocationError, check_available, create_reviewed_network, validate_pair

V4, V6 = '10.203.5.0/24', 'fd42:d0c0:1105:1::/64'
NAME = 'docuscout-identity-1234abcd'
ROUTES = {'4': [{'dst': 'default'}, {'dst': '192.168.5.0/24'}], '6': [{'dst': 'fe80::/64'}]}
NETWORK = dict(Id='a'*64, Name='retained-network', Driver='bridge', Scope='local', Internal=True,
    EnableIPv6=False, IPAM={'Config':[{'Subnet':'172.17.0.0/16'}]}, Options={}, Labels={}, Containers={})


class DockerFixture:
    def __init__(self, error=None):
        self.calls=[];self.networks=[copy.deepcopy(NETWORK)];self.error=error
        self.created=dict(Id='b'*64,Name=NAME,Driver='bridge',Scope='local',Internal=True,EnableIPv6=True,
            IPAM={'Config':[{'Subnet':V4},{'Subnet':V6}]},Options={'com.docker.network.bridge.enable_ip_masquerade':'false'},
            Labels={'docuscout.company':'DocuScout','docuscout.rehearsal':NAME},Containers={})
    def __call__(self,*args,**kwargs):
        self.calls.append(args)
        if args[:2]==('network','ls'): value='\n'.join(n['Id'] for n in self.networks)
        elif args[:2]==('network','inspect'):
            value=json.dumps([self.created] if args[2]=='b'*64 else self.networks)
        elif args[:2]==('network','create'):
            return SimpleNamespace(returncode=1 if self.error else 0,stderr=self.error or '',stdout='' if self.error else 'b'*64+'\n')
        else:raise AssertionError('Unexpected mutation or command')
        return SimpleNamespace(returncode=0,stderr='',stdout=value)
    def allocations(self):return [x for x in self.calls if x[:2]==('network','create')]


class AllocationTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='docuscout-network-unit-');self.addCleanup(self.temp.cleanup)
        self.out=Path(self.temp.name);self.docker=DockerFixture()
    def run_allocation(self,**kwargs):
        return create_reviewed_network(self.docker,NAME,V4,V6,self.out,route_reader=lambda:copy.deepcopy(ROUTES),**kwargs)
    def test_missing_pair_never_falls_back_to_default_pool(self):
        for v4,v6 in [(None,V6),(V4,None),('', '')]:
            with self.assertRaisesRegex(NetworkAllocationError,'EXPLICIT_NETWORK_PAIR_REQUIRED'):
                create_reviewed_network(self.docker,NAME,v4,v6,self.out)
        self.assertEqual(self.docker.calls,[])
    def test_private_bounded_canonical_ranges_required(self):
        for pair in [('8.8.8.0/24',V6),('127.0.0.0/24',V6),('10.203.0.0/16',V6),('10.203.5.1/24',V6),
                     (V4,'2001:db8::/64'),(V4,'fd00::/64'),(V4,'fd42:d0c0::/48'),(V4,'fd42:d0c0:1105:1::1/64'),(V6,V4)]:
            with self.subTest(pair=pair), self.assertRaisesRegex(NetworkAllocationError,'NETWORK_PAIR_RANGE_OR_FORMAT_INVALID'):
                validate_pair(*pair)
    def test_docker_ipv4_overlap_stops_before_create(self):
        self.docker.networks[0]['IPAM']['Config']=[{'Subnet':'10.203.0.0/16'}]
        with self.assertRaisesRegex(NetworkAllocationError,'NETWORK_OVERLAP_DOCKER_IPV4'):self.run_allocation()
        self.assertEqual(self.docker.allocations(),[])
    def test_docker_ipv6_overlap_stops_before_create(self):
        self.docker.networks[0]['IPAM']['Config']=[{'Subnet':V6}]
        with self.assertRaisesRegex(NetworkAllocationError,'NETWORK_OVERLAP_DOCKER_IPV6'):self.run_allocation()
        self.assertEqual(self.docker.allocations(),[])
    def test_vm_route_supernet_and_host_overlap(self):
        for family,dst in [('4','10.0.0.0/8'),('4','10.203.5.9'),('6','fd42:d0c0::/32'),('6','fd42:d0c0:1105:1::21')]:
            routes=copy.deepcopy(ROUTES);routes[family].append({'dst':dst})
            with self.subTest(dst=dst),self.assertRaisesRegex(NetworkAllocationError,'NETWORK_OVERLAP_VM_ROUTE_IPV'+family):
                check_available(validate_pair(V4,V6),self.docker.networks,routes,NAME)
    def test_incomplete_inventory_fails_closed(self):
        for routes in [{},{'4':[],'6':[]},{'4':[{}],'6':[{'dst':'::1'}]}]:
            with self.assertRaisesRegex(NetworkAllocationError,'NETWORK_INVENTORY_INVALID'):
                check_available(validate_pair(V4,V6),self.docker.networks,routes,NAME)
    def test_existing_name_is_not_reused(self):
        self.docker.networks[0]['Name']=NAME
        with self.assertRaisesRegex(NetworkAllocationError,'NETWORK_NAME_ALREADY_EXISTS'):self.run_allocation()
        self.assertEqual(self.docker.allocations(),[])
    def test_exhausted_default_pool_error_is_preserved_without_retry(self):
        self.docker.error='Error response from daemon: all predefined address pools have been fully subnetted\n'
        with self.assertRaisesRegex(NetworkAllocationError,'DEFAULT_ADDRESS_POOLS_EXHAUSTED'):self.run_allocation()
        self.assertEqual(len(self.docker.allocations()),1)
        record=json.loads((self.out/'network-allocation.json').read_text())
        self.assertEqual(record['status'],'failed-preserved');self.assertFalse(record['defaultPoolRequested'])
        self.assertEqual(record['createAttempts'],1)
    def test_racing_conflict_does_not_choose_another_pair(self):
        self.docker.error='Pool overlaps with other one on this address space'
        with self.assertRaisesRegex(NetworkAllocationError,'EXPLICIT_NETWORK_ALLOCATION_FAILED'):self.run_allocation()
        self.assertEqual(len(self.docker.allocations()),1)
    def test_success_has_exact_pair_internal_mode_and_one_attempt(self):
        result=self.run_allocation();self.assertEqual(result['status'],'created-and-verified')
        args=self.docker.allocations()[0];self.assertEqual(args.count('--subnet'),2)
        self.assertIn(V4,args);self.assertIn(V6,args);self.assertIn('--internal',args)
        self.assertIn('com.docker.network.bridge.enable_ip_masquerade=false',args)
        before=(self.out/'network-allocation.json').read_bytes()
        with self.assertRaises(FileExistsError):self.run_allocation()
        self.assertEqual((self.out/'network-allocation.json').read_bytes(),before)
        self.assertEqual(len(self.docker.allocations()),1)
    def test_bad_readback_fails_before_callers_create_workloads(self):
        self.docker.created['Internal']=False
        with self.assertRaisesRegex(NetworkAllocationError,'NETWORK_CREATE_READBACK_INVALID'):self.run_allocation()
        self.assertEqual(len(self.docker.allocations()),1)
        self.assertEqual(json.loads((self.out/'network-allocation.json').read_text())['id'],'b'*64)
    def test_all_callers_require_pair_and_use_shared_allocation(self):
        for file,extra in [('deployment/original/rehearsal/run.py',[]),
                           ('backend/tests/database-identity-acceptance.py',['--accepted-amd64','/absent']),
                           ('backend/tests/encrypted-database-recovery-acceptance.py',['--accepted-amd64','/absent','--crypto-result','/absent'])]:
            with self.subTest(caller=file):
                target=self.out/'must-not-exist'
                r=subprocess.run([sys.executable,'-B',str(ROOT/file),'--output',str(target),*extra],capture_output=True,text=True)
                self.assertEqual(r.returncode,2);self.assertIn('--ipv4-subnet',r.stderr);self.assertIn('--ipv6-subnet',r.stderr);self.assertFalse(target.exists())
                tree=ast.parse((ROOT/file).read_text())
                allocations=[n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='create_reviewed_network']
                self.assertEqual(len(allocations),1)
                direct=[n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='docker' and len(n.args)>1 and all(isinstance(a,ast.Constant) for a in n.args[:2]) and [a.value for a in n.args[:2]]==['network','create']]
                self.assertEqual(direct,[])


if __name__=='__main__':unittest.main()
