#!/usr/bin/env bash
# Re-creates the sparse clones that tools/convert.py reads. Usage: bash tools/fetch_sources.sh /tmp/src
set -e; D=${1:-/tmp/src}; mkdir -p "$D"; cd "$D"
sp(){ n=$1; u=$2; shift 2; [ -d $n ] || git clone -q --depth 1 --filter=blob:none --sparse "$u" $n; (cd $n && git sparse-checkout set "$@"); }
sp px4     https://github.com/PX4/PX4-SITL_gazebo-classic.git models/iris models/typhoon_h480 models/standard_vtol
sp rotors  https://github.com/ethz-asl/rotors_simulator.git rotors_description/meshes
sp cfs     https://github.com/bitcraze/crazyflie-simulation.git meshes
sp nasa    https://github.com/nasa/NASA-3D-Resources.git "3D Models/Global Hawk" "3D Models/Ingenuity Mars Helicopter"
sp webots  https://github.com/cyberbotics/webots.git projects/robots/dji/mavic/protos
echo "sources ready in $D  ->  pip install trimesh pycollada numpy pillow fast-simplification DracoPy && python3 tools/convert.py $D public/models && npm run optimize"
