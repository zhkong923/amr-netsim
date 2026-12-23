cmake_minimum_required(VERSION 3.16)
file(STRINGS "${CMAKE_CURRENT_SOURCE_DIR}/VERSION" AMR_VERSION LIMIT_COUNT 1)
string(REGEX MATCH "^[0-9]+[.][0-9]+[.][0-9]+" AMR_VERSION_NUMBER "${AMR_VERSION}")
project(AMRNetSim VERSION ${AMR_VERSION_NUMBER} LANGUAGES CXX)
message(STATUS "AMRNetSim ${AMR_VERSION}")

add_library(amr_geometry src/geometry.cpp)
target_include_directories(amr_geometry PUBLIC include)
target_compile_features(amr_geometry PUBLIC cxx_std_17)
set_target_properties(amr_geometry PROPERTIES CXX_EXTENSIONS OFF)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  target_compile_options(amr_geometry PRIVATE -Wall -Wextra -Wpedantic)
endif()

add_executable(amr_demo apps/demo.cpp)
target_link_libraries(amr_demo PRIVATE amr_geometry)

add_library(amr_network src/simulator.cpp src/network.cpp)
target_link_libraries(amr_network PUBLIC amr_geometry)
set_target_properties(amr_network PROPERTIES CXX_EXTENSIONS OFF)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  target_compile_options(amr_network PRIVATE -Wall -Wextra -Wpedantic)
endif()
add_executable(amr_network_demo apps/network_demo.cpp)
target_link_libraries(amr_network_demo PRIVATE amr_network)

add_library(amr_mac src/mac.cpp)
target_link_libraries(amr_mac PUBLIC amr_network)
set_target_properties(amr_mac PROPERTIES CXX_EXTENSIONS OFF)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  target_compile_options(amr_mac PRIVATE -Wall -Wextra -Wpedantic)
endif()
add_executable(amr_mac_demo apps/mac_demo.cpp)
target_link_libraries(amr_mac_demo PRIVATE amr_mac)

add_library(amr_scene src/scenario.cpp)
target_link_libraries(amr_scene PUBLIC amr_mac)
set_target_properties(amr_scene PROPERTIES CXX_EXTENSIONS OFF)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  target_compile_options(amr_scene PRIVATE -Wall -Wextra -Wpedantic)
endif()
add_executable(amr_scenario apps/scenario_demo.cpp)
target_link_libraries(amr_scenario PRIVATE amr_scene)

add_executable(amr_benchmark apps/benchmark.cpp)
target_link_libraries(amr_benchmark PRIVATE amr_scene)

include(CTest)
if(BUILD_TESTING)
  add_executable(amr_geometry_tests tests/geometry_test.cpp)
  target_link_libraries(amr_geometry_tests PRIVATE amr_geometry)
  add_test(NAME geometry COMMAND amr_geometry_tests)
  add_executable(amr_network_tests tests/network_test.cpp)
  target_link_libraries(amr_network_tests PRIVATE amr_network)
  add_test(NAME network COMMAND amr_network_tests)
  add_test(NAME crossing_demo COMMAND amr_network_demo crossing)
  add_test(NAME small_fleet_demo COMMAND amr_network_demo fleet 12 3)
  add_executable(amr_mac_tests tests/mac_test.cpp)
  target_link_libraries(amr_mac_tests PRIVATE amr_mac)
  add_test(NAME mac COMMAND amr_mac_tests)
  add_executable(amr_reliable_tests tests/reliable_test.cpp)
  target_link_libraries(amr_reliable_tests PRIVATE amr_mac)
  add_test(NAME reliable_mac COMMAND amr_reliable_tests)
  add_executable(amr_dcf_tests tests/dcf_test.cpp)
  target_link_libraries(amr_dcf_tests PRIVATE amr_mac)
  add_test(NAME dcf_access COMMAND amr_dcf_tests)
  add_test(NAME mac_hidden COMMAND amr_mac_demo hidden)
  add_test(NAME mac_sensed COMMAND amr_mac_demo sensed)
  add_test(NAME mac_crossing COMMAND amr_mac_demo crossing)
  add_test(NAME mac_small_fleet COMMAND amr_mac_demo fleet 12 3)
  add_executable(amr_scenario_tests tests/scenario_test.cpp)
  target_link_libraries(amr_scenario_tests PRIVATE amr_scene)
  add_test(NAME scenario COMMAND amr_scenario_tests)
  add_test(NAME scenario_crossing COMMAND amr_scenario "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/crossing.amr")
  add_test(NAME scenario_material_lab COMMAND amr_scenario "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/material_lab.amr" )
  add_test(NAME scenario_warehouse COMMAND amr_scenario "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/warehouse.amr")
  add_executable(amr_spatial_tests tests/spatial_test.cpp)
  target_link_libraries(amr_spatial_tests PRIVATE amr_scene)
  add_test(NAME spatial COMMAND amr_spatial_tests
    "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/crossing.amr"
    "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/warehouse.amr"
    "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/material_lab.amr"
    "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/reliable_lab.amr")
  find_package(Python3 COMPONENTS Interpreter QUIET)
  if(Python3_Interpreter_FOUND)
    add_test(NAME propagation_audit COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/propagation_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME contention_controls COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/contention_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME ns3_wifi_controls COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/ns3_wifi_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME industrial_sensitivity COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/industrial_sensitivity_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME material_audit COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/material_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME neighbor_analysis COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/neighbor_test.py" $<TARGET_FILE:amr_scenario>
      "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/reliable_lab.amr")
    add_test(NAME application_study COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/application_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME application_capacity COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/application_capacity_test.py"
      $<TARGET_FILE:amr_benchmark> $<TARGET_FILE:amr_scenario>)
    add_test(NAME final_study_smoke COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/final_study_test.py" $<TARGET_FILE:amr_benchmark>)
    add_test(NAME research_smoke COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/research_test.py" $<TARGET_FILE:amr_benchmark>)
    add_test(NAME benchmark_smoke COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/benchmark_test.py" $<TARGET_FILE:amr_benchmark>)
    add_test(NAME study_workbench COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/study_workbench_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME workbench COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/workbench_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME replay_export COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/replay_test.py" $<TARGET_FILE:amr_scenario>)
    add_test(NAME scenario_trace COMMAND "${Python3_EXECUTABLE}"
      "${CMAKE_CURRENT_SOURCE_DIR}/tests/trace_test.py" $<TARGET_FILE:amr_scenario>
      "${CMAKE_CURRENT_SOURCE_DIR}/scenarios/warehouse.amr")
  endif()
endif()
