(function(){
'use strict';
// A shallow glass box. The model and its compound collider share the same
// orientation. Units are screen widths, seconds and radians.
const hulls=[[[-0.003,0.054,0.851,0.191],[0.0,0.297,-0.701,0.204],[0.003,-0.149,0.06,0.192],[0.018,0.377,-0.238,0.282],[0.07,0.164,0.407,0.216],[0.0,-0.362,-0.362,0.21],[-0.001,-0.141,0.421,0.172],[0.0,0.014,-0.476,0.188],[-0.173,0.184,0.251,0.233]],[[-0.731,0.52,-0.011,0.091],[0.691,0.356,0.04,0.109],[-0.025,-0.355,0.043,0.157],[-0.001,0.186,0.037,0.083],[-0.176,-0.286,-0.083,0.114],[0.355,0.227,0.035,0.152],[0.66,0.509,0.04,0.106],[-0.077,-0.079,0.031,0.135],[-0.717,0.455,0.083,0.088]],[[-0.31,0.798,0.101,0.122],[-0.0,-0.846,-0.069,0.093],[0.253,0.236,-0.055,0.146],[-0.243,0.203,-0.056,0.139],[0.297,0.666,0.055,0.199],[-0.0,-0.421,-0.019,0.119],[0.0,-0.205,-0.078,0.145],[-0.278,0.508,-0.003,0.128],[0.0,-0.573,-0.058,0.092]],[[-0.402,0.565,0.528,0.168],[0.415,-0.122,-0.357,0.228],[-0.019,-0.496,0.382,0.398],[0.428,0.368,0.298,0.32],[-0.485,0.007,-0.177,0.173],[0.003,0.365,-0.311,0.309],[0.496,0.079,0.001,0.219],[-0.466,0.198,0.153,0.248],[-0.313,-0.201,-0.464,0.22]],[[-0.75,0.545,-0.026,0.127],[0.666,0.203,0.042,0.126],[-0.059,-0.488,0.008,0.152],[-0.072,0.197,0.072,0.118],[0.646,0.57,-0.064,0.114],[-0.067,-0.09,0.007,0.125],[0.61,0.267,-0.097,0.12],[0.668,0.397,0.03,0.118],[-0.032,0.207,-0.069,0.137]],[[0.22,-0.558,0.431,0.221],[-0.193,0.517,-0.415,0.248],[0.234,-0.072,-0.316,0.257],[0.224,0.494,0.085,0.287],[-0.314,-0.398,0.339,0.301],[-0.329,0.321,0.055,0.311],[0.351,-0.168,0.236,0.262],[-0.174,0.024,-0.294,0.262],[0.299,0.382,-0.292,0.271]],[[0.055,0.819,-0.285,0.132],[0.054,-0.822,-0.288,0.129],[-0.04,-0.004,0.234,0.15],[-0.092,-0.001,-0.353,0.096],[-0.053,0.302,-0.152,0.145],[-0.045,-0.269,0.07,0.146],[-0.1,0.326,0.069,0.124],[0.006,0.006,-0.02,0.162],[0.0,-0.302,-0.149,0.151]],[[-0.0,0.067,0.896,0.085],[-0.0,-0.125,-0.945,0.083],[-0.0,0.043,-0.003,0.083],[-0.0,0.089,0.433,0.105],[0.0,0.05,-0.636,0.105],[-0.0,-0.093,-0.365,0.099],[-0.0,0.018,0.154,0.083],[0.0,0.062,-0.177,0.084],[-0.0,0.01,-0.906,0.083]],[[0.0,0.329,-0.69,0.211],[0.0,0.274,0.732,0.189],[0.0,-0.324,-0.427,0.215],[-0.0,0.418,0.404,0.177],[0.137,-0.01,0.352,0.174],[-0.001,0.021,-0.064,0.217],[0.0,0.03,-0.666,0.227],[-0.137,-0.01,0.352,0.174],[0.002,0.366,-0.249,0.237]],[[0.0,0.316,-0.74,0.157],[-0.0,0.174,0.74,0.163],[0.0,-0.143,0.167,0.156],[0.0,0.266,0.134,0.127],[0.0,-0.177,-0.419,0.202],[0.0,0.084,0.276,0.148],[0.0,0.177,-0.372,0.192],[-0.0,-0.01,-0.023,0.169],[0.0,-0.005,-0.718,0.151]],[[0.003,-0.424,-0.577,0.209],[0.186,0.426,0.76,0.147],[-0.0,0.396,-0.442,0.296],[-0.004,0.007,0.22,0.244],[0.001,-0.07,-0.428,0.264],[0.208,0.387,0.194,0.213],[0.0,-0.01,0.78,0.255],[-0.19,0.401,0.198,0.221],[-0.172,0.418,0.762,0.155]],[[-0.023,-0.07,0.821,0.225],[0.0,0.203,-0.842,0.162],[-0.057,0.124,0.06,0.21],[0.021,-0.079,-0.278,0.201],[0.01,0.2,0.862,0.194],[0.034,-0.01,0.33,0.197],[0.178,0.102,-0.183,0.188],[-0.163,0.116,-0.241,0.2],[-0.067,0.196,0.462,0.246]],[[-0.047,-0.147,0.795,0.188],[-0.024,0.238,-0.812,0.188],[-0.071,0.232,0.303,0.231],[-0.02,-0.063,-0.245,0.235],[-0.021,0.236,-0.275,0.22],[0.164,0.141,0.795,0.178],[-0.051,-0.033,0.241,0.183],[0.057,0.171,0.037,0.19],[-0.181,0.176,0.802,0.185]],[[0.055,-0.22,-0.771,0.171],[0.081,0.193,0.829,0.192],[-0.162,0.269,0.045,0.188],[0.056,-0.239,0.0,0.17],[0.009,0.247,0.528,0.203],[0.05,0.152,-0.35,0.217],[0.017,-0.034,0.758,0.198],[0.047,-0.225,-0.429,0.204],[0.033,0.062,-0.882,0.145]],[[-0.0,-0.046,-0.681,0.158],[0.0,0.418,0.671,0.184],[-0.132,-0.236,0.368,0.177],[0.043,0.144,0.099,0.22],[0.003,-0.42,-0.226,0.222],[-0.002,0.07,0.443,0.157],[0.188,-0.2,0.301,0.212],[-0.246,-0.107,0.099,0.229],[0.009,-0.097,-0.344,0.15]],[[-0.0,-0.806,0.048,0.147],[0.15,0.829,0.081,0.154],[0.003,0.181,-0.033,0.15],[-0.347,0.556,0.036,0.15],[0.343,0.575,0.04,0.16],[0.01,-0.396,0.105,0.173],[-0.001,0.492,0.024,0.157],[-0.062,-0.146,-0.039,0.192],[-0.189,0.803,0.079,0.163]],[[-0.0,0.894,0.051,0.176],[0.0,-0.799,-0.19,0.159],[-0.003,-0.113,-0.182,0.138],[0.0,0.467,-0.262,0.197],[-0.0,0.496,0.229,0.181],[0.004,-0.421,-0.129,0.146],[-0.225,0.662,0.08,0.201],[0.225,0.662,0.08,0.201],[0.0,0.247,-0.152,0.162]],[[0.046,0.279,-0.793,0.149],[-0.032,0.106,0.723,0.171],[-0.045,-0.27,-0.041,0.195],[0.044,0.221,-0.173,0.13],[-0.104,-0.231,0.592,0.158],[-0.044,0.192,0.391,0.167],[0.039,-0.006,-0.364,0.135],[0.047,0.268,-0.495,0.162],[-0.081,-0.16,0.26,0.164]],[[-0.004,-0.157,0.836,0.103],[-0.008,0.246,-0.867,0.114],[-0.006,-0.001,-0.135,0.17],[-0.002,0.255,0.539,0.083],[-0.009,-0.238,-0.865,0.118],[-0.038,0.067,-0.623,0.16],[-0.009,-0.002,0.324,0.123],[-0.008,-0.01,0.654,0.117],[0.038,0.013,-0.457,0.125]],[[0.0,0.054,0.832,0.156],[-0.0,0.128,-0.922,0.123],[0.0,0.001,-0.028,0.116],[-0.001,-0.151,-0.568,0.099],[0.0,-0.004,0.427,0.116],[-0.0,0.144,-0.227,0.143],[-0.0,0.015,-0.726,0.11],[0.0,-0.121,-0.301,0.133],[0.0,0.025,0.197,0.1]],[[-0.049,0.042,0.82,0.145],[-0.048,0.124,-0.922,0.126],[0.095,0.168,-0.025,0.122],[-0.049,-0.163,-0.385,0.153],[-0.047,0.008,0.347,0.129],[-0.044,0.1,-0.208,0.145],[0.071,0.139,0.479,0.149],[-0.044,0.003,0.038,0.115],[-0.051,-0.047,-0.676,0.15]],[[-0.0,0.025,0.889,0.085],[-0.0,-0.065,-0.914,0.102],[0.0,0.137,-0.028,0.103],[-0.0,-0.114,-0.367,0.106],[-0.0,0.02,0.419,0.083],[0.0,0.013,-0.636,0.104],[0.0,0.145,0.258,0.109],[0.0,-0.017,0.119,0.096],[0.0,0.039,-0.155,0.09]],[[0.066,0.075,0.943,0.083],[0.067,0.073,-0.908,0.112],[0.069,0.034,-0.078,0.143],[-0.131,0.202,-0.55,0.103],[0.068,-0.171,-0.561,0.09],[0.067,0.077,0.558,0.121],[0.05,0.053,-0.636,0.114],[0.056,0.081,-0.428,0.114],[0.065,0.075,0.803,0.087]],[[-0.006,-0.021,0.946,0.083],[-0.005,0.11,-0.906,0.113],[0.001,-0.054,0.108,0.103],[-0.002,-0.058,0.473,0.104],[-0.002,-0.043,-0.546,0.102],[0.011,0.014,0.673,0.097],[0.0,0.06,-0.678,0.101],[-0.004,-0.024,-0.195,0.103],[-0.001,-0.107,-0.348,0.101]],[[-0.272,0.355,0.67,0.168],[0.319,0.116,-0.75,0.142],[-0.273,-0.068,-0.217,0.19],[-0.268,0.482,-0.479,0.181],[0.324,0.01,0.342,0.306],[0.315,-0.436,-0.429,0.2],[0.322,0.092,-0.369,0.196],[-0.284,0.323,0.203,0.158],[-0.273,0.351,-0.128,0.172]],[[-0.325,0.448,0.544,0.157],[0.325,-0.505,-0.129,0.212],[-0.337,0.393,-0.324,0.179],[0.326,-0.005,0.294,0.223],[-0.325,-0.161,0.09,0.187],[0.335,0.021,-0.541,0.173],[-0.352,0.373,0.021,0.192],[0.353,0.012,-0.189,0.196],[-0.327,0.218,0.428,0.151]],[[0.433,-0.337,-0.496,0.197],[-0.373,0.402,0.577,0.17],[-0.461,-0.08,-0.394,0.183],[0.373,0.093,0.387,0.188],[-0.375,0.413,0.044,0.191],[0.375,0.093,-0.154,0.203],[-0.393,0.054,0.148,0.173],[0.395,-0.254,-0.116,0.193],[-0.395,0.057,-0.163,0.157]],[[0.28,-0.54,-0.635,0.136],[-0.277,0.525,0.468,0.215],[-0.278,-0.016,-0.052,0.152],[0.276,0.103,0.253,0.244],[0.266,0.006,-0.129,0.121],[-0.267,0.364,0.079,0.119],[0.277,-0.356,-0.179,0.169],[-0.276,0.131,0.275,0.151],[-0.28,-0.166,-0.428,0.135]],[[0.725,-0.168,-0.511,0.109],[-0.449,0.085,0.522,0.134],[0.45,-0.216,0.352,0.129],[-0.72,0.142,-0.314,0.135],[-0.56,-0.093,0.007,0.159],[0.566,-0.403,-0.176,0.157],[0.518,0.063,0.047,0.132],[-0.491,0.299,0.159,0.177],[0.473,-0.072,-0.093,0.156]],[[-0.389,0.406,0.44,0.185],[0.389,-0.558,-0.264,0.226],[-0.389,-0.197,0.1,0.181],[0.389,-0.034,0.204,0.202],[0.389,-0.476,0.082,0.211],[-0.391,0.32,0.067,0.16],[0.391,-0.101,-0.172,0.174],[-0.389,-0.013,0.361,0.199],[-0.388,-0.014,-0.215,0.198]],[[-0.764,0.51,-0.012,0.133],[0.776,0.307,0.001,0.1],[0.0,-0.449,0.029,0.156],[-0.006,0.173,-0.008,0.108],[-0.708,0.285,-0.008,0.14],[-0.004,-0.144,0.045,0.15],[0.764,0.525,-0.019,0.127],[0.048,0.014,-0.077,0.129],[0.587,0.283,-0.012,0.122]],[[0.032,-0.676,0.026,0.083],[-0.672,0.573,-0.023,0.123],[0.695,0.51,-0.003,0.145],[-0.029,0.229,-0.008,0.111],[0.061,0.54,-0.022,0.139],[-0.012,-0.221,0.029,0.147],[-0.635,0.357,-0.013,0.112],[-0.258,0.675,-0.114,0.179],[0.298,0.484,-0.014,0.116]],[[-0.788,0.503,-0.023,0.092],[0.684,0.276,-0.024,0.136],[-0.115,-0.501,0.039,0.099],[-0.09,0.218,0.043,0.132],[-0.143,-0.113,0.033,0.122],[0.318,0.208,-0.025,0.143],[0.657,0.489,-0.022,0.11],[-0.168,0.101,-0.029,0.113],[-0.128,0.261,-0.078,0.108]],[[0.001,0.861,-0.173,0.127],[-0.0,-0.88,0.069,0.155],[0.0,-0.1,-0.037,0.163],[0.0,-0.367,-0.164,0.176],[-0.0,0.497,-0.176,0.16],[-0.0,-0.299,0.133,0.2],[-0.0,0.635,0.001,0.139],[-0.0,-0.809,-0.162,0.165],[-0.0,0.253,0.021,0.163]],[[0.033,-0.861,-0.003,0.136],[0.017,0.881,0.052,0.121],[0.036,-0.101,0.165,0.129],[0.017,0.579,-0.077,0.135],[0.033,-0.351,0.046,0.154],[0.001,-0.036,-0.081,0.114],[0.033,0.592,0.127,0.122],[0.029,0.228,0.141,0.135],[0.026,0.248,-0.128,0.126]],[[0.0,-0.883,-0.008,0.165],[0.0,0.852,-0.004,0.152],[-0.001,0.077,0.158,0.167],[0.002,-0.492,-0.014,0.178],[0.001,0.429,-0.132,0.179],[-0.009,-0.018,-0.165,0.162],[-0.094,-0.209,0.03,0.15],[-0.0,0.497,0.124,0.159],[0.103,-0.196,0.017,0.154]],[[-0.004,0.129,0.969,0.083],[-0.0,-0.108,-0.918,0.083],[0.001,0.13,-0.172,0.109],[0.0,0.132,-0.57,0.117],[-0.0,0.131,0.285,0.088],[0.0,-0.181,-0.77,0.083],[-0.002,0.143,-0.316,0.096],[0.0,0.084,-0.859,0.104],[0.0,0.137,0.811,0.083]],[[0.001,-0.112,-0.888,0.1],[0.003,-0.111,0.873,0.123],[-0.001,-0.001,0.103,0.182],[0.008,-0.009,0.546,0.153],[0.104,-0.013,-0.384,0.158],[-0.094,0.002,-0.371,0.16],[-0.09,0.051,0.738,0.126],[0.034,0.092,0.85,0.132],[0.0,-0.005,-0.604,0.103]],[[-0.003,-0.092,-0.884,0.107],[-0.006,0.007,0.9,0.165],[-0.089,0.03,-0.133,0.156],[-0.009,-0.005,0.217,0.171],[0.013,0.052,-0.693,0.118],[-0.004,0.006,-0.438,0.116],[-0.091,-0.005,0.662,0.118],[0.105,-0.005,0.663,0.11],[0.105,-0.044,-0.128,0.142]],[[-0.003,-0.173,-0.833,0.138],[0.008,0.093,0.841,0.175],[0.002,0.155,-0.114,0.207],[0.008,-0.085,0.59,0.173],[0.0,0.125,-0.797,0.151],[0.002,-0.003,-0.433,0.164],[-0.018,0.081,0.449,0.196],[-0.023,-0.108,0.837,0.176],[-0.032,-0.059,0.064,0.233]],[[-0.089,-0.386,-0.818,0.24],[-0.0,0.044,0.763,0.164],[-0.0,0.081,-0.103,0.151],[0.0,-0.204,-0.228,0.12],[-0.0,0.115,0.197,0.197],[0.0,-0.083,0.544,0.194],[-0.005,0.023,-0.472,0.179],[-0.014,-0.47,-0.373,0.154],[0.0,0.511,-0.015,0.233]],[[-0.076,0.06,-0.803,0.178],[0.06,0.078,0.891,0.154],[0.055,-0.209,0.027,0.179],[0.058,0.149,0.2,0.182],[0.049,-0.108,-0.603,0.15],[0.055,-0.108,0.572,0.182],[-0.028,-0.08,-0.147,0.151],[0.059,0.224,0.588,0.177],[0.135,0.124,-0.74,0.173]],[[0.2,-0.008,-0.658,0.178],[0.023,0.17,0.792,0.232],[-0.004,-0.283,-0.095,0.216],[-0.129,0.462,0.13,0.127],[-0.152,-0.098,0.623,0.256],[-0.002,0.462,-0.479,0.17],[-0.046,-0.217,-0.482,0.263],[0.128,0.463,0.13,0.126],[-0.033,0.38,-0.824,0.217]],[[-0.002,-0.256,-0.668,0.217],[0.0,0.157,0.803,0.16],[-0.014,0.419,-0.163,0.227],[0.004,-0.088,-0.026,0.189],[0.019,-0.114,-0.411,0.202],[0.258,0.191,-0.148,0.236],[-0.0,0.219,-0.628,0.25],[-0.27,0.148,-0.187,0.204],[-0.008,0.162,0.414,0.2]],[[0.0,-0.042,-0.726,0.228],[-0.003,-0.016,0.745,0.178],[-0.003,0.488,0.514,0.195],[-0.207,0.026,0.052,0.241],[0.0,-0.468,-0.658,0.209],[0.069,0.172,-0.181,0.259],[0.036,0.142,0.472,0.234],[0.016,-0.187,-0.256,0.228],[0.005,-0.257,0.439,0.25]],[[0.0,-0.12,-0.788,0.204],[0.0,0.014,0.911,0.137],[0.0,-0.247,-0.042,0.232],[0.0,0.223,0.366,0.204],[0.014,0.102,-0.436,0.196],[-0.002,-0.225,-0.442,0.197],[0.0,-0.091,0.286,0.214],[-0.0,0.115,-0.059,0.203],[0.002,-0.253,0.588,0.17]],[[0.0,0.161,0.786,0.155],[0.0,-0.233,-0.819,0.153],[-0.0,0.222,-0.332,0.133],[0.0,0.276,-0.699,0.182],[0.0,-0.323,-0.479,0.13],[-0.04,-0.107,-0.032,0.138],[-0.056,0.156,0.202,0.109],[0.0,-0.095,-0.458,0.129],[-0.006,0.134,-0.07,0.146]],[[0.007,0.141,0.704,0.183],[-0.0,0.124,-0.841,0.16],[-0.038,0.387,0.074,0.198],[0.001,-0.239,-0.226,0.197],[0.005,-0.075,0.267,0.2],[0.0,0.048,-0.494,0.158],[-0.089,0.264,0.374,0.189],[-0.0,0.419,-0.453,0.212],[-0.003,-0.126,0.655,0.139]],[[0.011,0.18,-0.753,0.239],[0.0,0.032,0.922,0.202],[-0.036,0.108,0.091,0.255],[-0.001,-0.262,-0.381,0.235],[0.002,-0.21,0.423,0.18],[0.0,0.33,0.572,0.211],[-0.108,0.287,-0.332,0.237],[-0.001,0.009,0.521,0.208],[0.167,0.166,-0.122,0.213]],[[0.0,0.232,0.886,0.086],[0.0,-0.345,-0.853,0.109],[-0.0,0.298,-0.28,0.14],[0.0,0.278,-0.818,0.15],[0.0,0.181,0.288,0.109],[0.0,-0.002,-0.702,0.153],[-0.0,0.104,-0.369,0.083],[-0.0,-0.35,-0.596,0.083],[-0.0,0.328,0.81,0.083]],[[0.0,0.095,-0.763,0.134],[-0.302,0.133,0.85,0.268],[-0.054,0.267,0.123,0.194],[-0.001,-0.208,-0.244,0.186],[0.221,0.273,0.85,0.267],[0.006,-0.069,0.189,0.173],[-0.0,0.073,0.523,0.165],[0.0,0.13,-0.464,0.218],[0.074,-0.257,0.818,0.285]],[[0.021,-0.261,-0.705,0.15],[0.014,0.274,0.84,0.172],[-0.119,0.17,-0.2,0.202],[0.016,-0.05,-0.078,0.184],[0.021,0.254,0.213,0.214],[0.008,0.217,-0.56,0.186],[0.178,0.043,-0.37,0.161],[-0.033,-0.057,-0.508,0.172],[0.018,0.098,0.76,0.205]],[[0.011,0.315,0.82,0.232],[-0.008,-0.235,-0.566,0.23],[0.01,0.321,-0.378,0.204],[0.027,-0.147,0.1,0.219],[-0.237,0.077,-0.039,0.22],[0.234,0.045,-0.252,0.197],[0.065,0.265,0.081,0.219],[-0.002,0.167,-0.686,0.208],[0.009,0.222,0.443,0.2]],[[0.367,0.556,0.499,0.248],[-0.155,-0.305,-0.433,0.217],[0.413,-0.448,0.182,0.304],[-0.002,0.377,-0.298,0.242],[-0.393,0.466,0.405,0.293],[-0.55,-0.184,0.198,0.083],[0.153,-0.303,-0.436,0.218],[-0.335,-0.651,0.194,0.16],[0.358,0.292,0.212,0.178]],[[-0.387,-0.409,0.585,0.206],[0.277,0.343,-0.576,0.186],[-0.318,0.355,0.063,0.293],[0.402,-0.225,0.46,0.269],[-0.39,-0.195,-0.517,0.207],[0.336,-0.188,-0.493,0.273],[0.339,0.354,0.051,0.279],[-0.249,0.337,-0.563,0.218],[-0.386,-0.082,0.364,0.139]],[[0.326,0.467,-0.386,0.364],[-0.304,-0.578,0.146,0.299],[-0.3,0.23,0.557,0.344],[-0.292,-0.365,-0.691,0.153],[0.39,0.155,0.514,0.389],[0.322,-0.587,0.129,0.284],[-0.27,0.493,-0.286,0.379],[0.288,-0.359,-0.695,0.153],[-0.02,-0.058,0.081,0.281]],[[0.342,0.163,-0.698,0.337],[-0.035,-0.14,0.709,0.293],[-0.01,0.312,0.38,0.405],[0.32,-0.345,0.271,0.302],[-0.441,-0.019,-0.029,0.245],[-0.185,-0.257,-0.663,0.356],[-0.335,0.323,-0.675,0.263],[-0.227,-0.384,0.379,0.3],[0.44,0.017,-0.057,0.228]],[[0.135,-0.179,-0.69,0.258],[0.0,-0.066,0.8,0.179],[0.027,0.169,-0.057,0.199],[-0.143,-0.199,0.269,0.191],[-0.161,-0.203,-0.646,0.203],[0.032,0.192,-0.384,0.22],[-0.008,0.134,-0.707,0.191],[0.029,-0.161,0.048,0.215],[0.026,-0.209,0.549,0.216]],[[-0.165,0.475,-0.69,0.212],[0.157,-0.288,0.619,0.234],[0.128,-0.374,-0.342,0.221],[0.052,-0.222,0.055,0.205],[-0.352,0.01,-0.518,0.181],[0.341,-0.402,0.143,0.19],[0.034,0.022,-0.46,0.245],[-0.186,-0.438,-0.262,0.197],[-0.01,-0.466,0.184,0.177]],[[0.184,0.001,0.787,0.17],[0.174,0.077,-0.806,0.238],[-0.166,-0.005,-0.157,0.241],[0.276,0.152,0.099,0.268],[0.121,-0.364,0.386,0.128],[-0.168,0.08,-0.668,0.224],[0.179,-0.081,-0.239,0.23],[0.003,0.223,-0.271,0.166],[0.182,0.011,0.479,0.162]],[[-0.091,-0.157,-0.809,0.163],[0.153,0.031,0.839,0.212],[0.158,0.305,-0.068,0.175],[-0.214,-0.274,0.015,0.202],[0.162,0.043,0.288,0.208],[0.106,-0.013,-0.391,0.207],[0.157,0.257,-0.582,0.224],[-0.203,-0.261,-0.507,0.2],[0.13,-0.079,-0.006,0.214]],[[0.213,-0.083,0.666,0.256],[-0.212,-0.231,-0.645,0.283],[0.292,-0.239,-0.013,0.232],[-0.147,0.123,-0.125,0.21],[-0.111,-0.17,-0.124,0.184],[0.189,-0.005,-0.425,0.193],[0.042,-0.101,0.223,0.219],[-0.242,0.281,-0.591,0.283],[0.239,0.101,0.078,0.223]],[[-0.257,-0.024,-0.702,0.265],[0.322,-0.0,0.722,0.187],[0.277,-0.239,-0.207,0.2],[0.308,0.196,-0.032,0.201],[-0.192,-0.246,-0.1,0.266],[0.26,0.063,-0.525,0.215],[-0.206,0.311,-0.419,0.276],[0.322,-0.0,0.143,0.17],[-0.02,-0.348,-0.254,0.217]],[[-0.038,-0.764,-0.49,0.09],[-0.008,0.639,0.26,0.189],[-0.059,0.087,0.416,0.228],[-0.039,0.035,-0.234,0.23],[-0.038,0.764,-0.49,0.09],[0.131,-0.009,0.103,0.244],[-0.004,-0.676,0.24,0.147],[-0.032,-0.53,-0.212,0.12],[-0.052,0.535,-0.226,0.111]],[[-0.056,0.791,-0.381,0.117],[-0.056,-0.791,-0.381,0.117],[-0.049,-0.002,0.45,0.126],[-0.052,-0.0,-0.427,0.202],[0.113,-0.327,0.002,0.182],[-0.056,0.446,0.078,0.17],[-0.097,-0.143,0.191,0.172],[-0.053,-0.459,0.08,0.157],[-0.029,0.119,0.185,0.193]]];
const abs=Math.abs,max=Math.max,min=Math.min,clamp=(x,a,b)=>max(a,min(x,b));
function tankWorld(counts,H,impact){
 const n=counts.reduce((a,b)=>a+b,0),remaining=counts.slice();
 const pile=[],moving=[],bins=new Map(),r=min(.248,H*.223),depth=r*.64,dt=1/90;
 let age=0,next=0,born=0,calm=!n,hits=-1,top=0,chosen=-1;
 // Settled models are spatially indexed. Distance from the current viewport
 // doesn't change their pose, scale or contribution to the total.
 function visible(low,high){
  const list=[];
  for(let i=Math.floor(low-r*1.15);i<=Math.floor(high+r*1.15);i++){
   const band=bins.get(i);
   if(band)for(const b of band)if(b.y+r*1.15>=low&&b.y-r*1.15<=high)list.push(b)
  }
  for(const b of moving)if(b.y+r*1.15>=low&&b.y-r*1.15<=high)list.push(b);
  return list
 }
 function transform(b){
  const M=b.m,cs=b.cells;
  b.low=1e4;b.high=-1e4;b.left=1e4;b.right=-1e4;b.near=-1e4;b.far=1e4;
  for(let i=0;i<cs.length;i++){
   const p=cs[i],q=p.q,x=q[0]*r,y=q[1]*r,z=q[2]*r,t=p.r=r*q[3]*.88;
   p.x=M[0]*x+M[3]*y+M[6]*z;p.y=M[1]*x+M[4]*y+M[7]*z;p.z=M[2]*x+M[5]*y+M[8]*z;
   if(p.y-t<b.low){b.low=p.y-t;b.foot=p}
   if(p.x-t<b.left){b.left=p.x-t;b.l=p}
   if(p.x+t>b.right){b.right=p.x+t;b.rt=p}
   if(p.z+t>b.near){b.near=p.z+t;b.front=p}
   if(p.z-t<b.far){b.far=p.z-t;b.back=p}
   b.high=max(b.high,p.y+t)
  }
 }
 function orient(b){
  let x=b.qx,y=b.qy,z=b.qz,w=b.qw;
  const a=b.wx*dt*.5,c=b.wy*dt*.5,d=b.wz*dt*.5;
  b.qx+=a*w+c*z-d*y;b.qy+=c*w+d*x-a*z;b.qz+=d*w+a*y-c*x;b.qw-=a*x+c*y+d*z;
  const s=1/Math.sqrt(b.qx*b.qx+b.qy*b.qy+b.qz*b.qz+b.qw*b.qw);
  x=b.qx*=s;y=b.qy*=s;z=b.qz*=s;w=b.qw*=s;
  const M=b.m;
  M[0]=1-2*(y*y+z*z);M[1]=2*(x*y+z*w);M[2]=2*(x*z-y*w);
  M[3]=2*(x*y-z*w);M[4]=1-2*(x*x+z*z);M[5]=2*(y*z+x*w);
  M[6]=2*(x*z+y*w);M[7]=2*(y*z-x*w);M[8]=1-2*(x*x+y*y);
  transform(b)
 }
 function spawn(){
  if(chosen<0){
   let x=Math.random()*(n-born);chosen=0;
   while(chosen<remaining.length-1&&x>=remaining[chosen])x-=remaining[chosen++]
  }
  const neighbors=visible(top-1.1,top+H+2*r);
  const id=chosen,cells=hulls[id].map(q=>({q:q}));
  const ext=[0,0,0];cells.forEach(p=>{for(let k=0;k<3;k++)ext[k]=max(ext[k],abs(p.q[k])+p.q[3])});
  const yaw=(ext[0]<ext[2]?-1.46:-.12)+Math.random()*.23;
  const roll=(Math.random()-.5)*2.45,a=Math.sin(yaw*.5),c=Math.cos(yaw*.5),s=Math.sin(roll*.5),t=Math.cos(roll*.5);
  const b={id:id,seq:born+1,cells:cells,m:new Float32Array(9),x:(Math.random()-.5)*(1-2.12*r),
   y:max(H,top+min(H*.52,.86))+r*1.12,z:(Math.random()-.5)*depth*.65,vx:(Math.random()-.5)*.105,vy:-1.12,vz:0,
   qx:-s*a,qy:t*a,qz:s*c,qw:t*c,wx:Math.random()-.5,wy:Math.random()-.5,wz:(Math.random()-.5)*2.85,
   landed:false,asleep:false,rest:0,contact:0,birth:age};
  orient(b);
  // Only admit a new body through a clear part of the opening.
  const lo=-.493-b.left,hi=.493-b.right;
  let best=-Infinity;
  for(let k=0;k<7;k++){
   const trial=lo+(hi-lo)*(k+Math.random())/7;
   let score=.07*Math.random(),height=max(0,top-1.1);
   for(const other of neighbors){
    if(b.y+b.low>other.y+other.high+.025){
     if(other.asleep){
      for(const p of other.cells){
       if(abs(other.x+p.x-trial)<p.r+.32*r)height=max(height,other.y+p.y+p.r)
      }
     }else if(abs(other.x-trial)<r)score-=r*.65;
     continue
    }
    if(trial+b.left<other.x+other.right-.01||trial+b.right>other.x+other.left+.01)continue;
    score=-Infinity;break
   }
   score-=height;
   if(score>best){best=score;b.x=trial}
  }
  if(best===-Infinity){next=age+.024;return}
  remaining[id]--;chosen=-1;pile.push(b);moving.push(b);born++;next=age+clamp(3.6/n,.077,.32)
 }
 // Normal impulses include the moment arm at the contact point.
 function hit(a,b,p,q,nx,ny,nz,over){
  if(a.asleep){
   if(b&&!b.asleep)hit(b,a,q,p,-nx,-ny,-nz,over);
   return
  }
  const moving=b&&!b.asleep;
  const k=1.55/(r*r),ax=p.y*nz-p.z*ny,ay=p.z*nx-p.x*nz,az=p.x*ny-p.y*nx;
  let v=a.vx*nx+a.vy*ny+a.vz*nz+a.wx*ax+a.wy*ay+a.wz*az;
  let mass=1+k*(ax*ax+ay*ay+az*az),bx=0,by=0,bz=0;
  if(moving){
   bx=q.y*nz-q.z*ny;by=q.z*nx-q.x*nz;bz=q.x*ny-q.y*nx;
   v-=b.vx*nx+b.vy*ny+b.vz*nz+b.wx*bx+b.wy*by+b.wz*bz;
   mass+=1+k*(bx*bx+by*by+bz*bz)
  }
  const push=min(.065*r,max(0,over-.00032)*(moving ? .32:.72));
  a.x+=push*nx;a.y+=push*ny;a.z+=push*nz;
  if(moving){b.x-=push*nx;b.y-=push*ny;b.z-=push*nz}
  if(ny>.19&&!moving){
   a.support=true;
   const contact=p.x-p.r*nx;
   a.minX=min(a.minX,contact);a.maxX=max(a.maxX,contact);
   if(!a.landed){
    a.landed=true;a.contact=age;
    if(v<-.95&&age-hits>.34){hits=age;impact(min(2.7,-v),a.id,a.y)}
   }
  }
  if(v>=0)return;
  const impulse=-v*(v< -1.1&&!moving&&age===a.contact ? 1.065:1)/mass;
  a.vx+=impulse*nx;a.vy+=impulse*ny;a.vz+=impulse*nz;
  a.wx+=impulse*k*ax;a.wy+=impulse*k*ay;a.wz+=impulse*k*az;
  if(moving){
   b.vx-=impulse*nx;b.vy-=impulse*ny;b.vz-=impulse*nz;
   b.wx-=impulse*k*bx;b.wy-=impulse*k*by;b.wz-=impulse*k*bz
  }

 }
 function walls(b){
  if(b.y+b.low<0)hit(b,null,b.foot,null,0,1,0,-b.y-b.low);
  if(b.x+b.left<-.5)hit(b,null,b.l,null,1,0,0,-.5-b.x-b.left);
  if(b.x+b.right>.5)hit(b,null,b.rt,null,-1,0,0,b.x+b.right-.5);
  if(b.near-b.far>2*depth){
   b.z=-(b.near+b.far)*.5;b.vz=0;b.wx*=.74;b.wy*=.74
  }else if(b.z+b.far< -depth)hit(b,null,b.back,null,0,0,1,-depth-b.z-b.far);
  else if(b.z+b.near>depth)hit(b,null,b.front,null,0,0,-1,b.z+b.near-depth)
 }
 function collide(a,b){
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  if(x+a.right<b.left||x+a.left>b.right||y+a.low>b.high||z+a.near<b.far||z+a.far>b.near)return;
  let dist=0,A,B,X,Y,Z;
  for(let i=0;i<a.cells.length;i++){
   const p=a.cells[i],u=x+p.x,v=y+p.y,w=z+p.z;
   for(let j=0;j<b.cells.length;j++){
    const q=b.cells[j],t=p.r+q.r,dx=u-q.x,dy=v-q.y,dz=w-q.z;
    const l=dx*dx+dy*dy+dz*dz;
    if(l>=t*t||l<1e-12)continue;
    const d=Math.sqrt(l);
    if(t-d>dist){dist=t-d;X=dx/d;Y=dy/d;Z=dz/d;A=p;B=q}
   }
  }
  if(A)hit(a,b,A,B,X,Y,Z,dist)
 }
 function freeze(b){
  top=max(top,b.y+b.high);
  const band=Math.floor(b.y);
  if(!bins.has(band))bins.set(band,[]);
  bins.get(band).push(b);
  b.asleep=true;b.vx=b.vy=b.vz=b.wx=b.wy=b.wz=0
 }
 function step(){
  if(calm)return;
  age+=dt;
  if(born<n&&age>=next)spawn();

  for(const b of moving){
   b.vy=max(-3.35,b.vy-6.3*dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
   b.wx=clamp(b.wx,-3,3);b.wy=clamp(b.wy,-3,3);b.wz=clamp(b.wz,-3.8,3.8);
   b.wx*=.97;b.wy*=.97;b.wz*=.991;
   b.support=false;b.minX=1;b.maxX=-1;orient(b)
  }
  for(let pass=0;pass<4;pass++){
   for(const a of moving){
    walls(a);
    for(let index=Math.floor(a.y-2.34*r);index<=Math.floor(a.y+2.34*r);index++){
     const band=bins.get(index);
     if(band)for(const b of band)if(abs(a.y-b.y)<2.34*r&&a.y+a.high>=b.y+b.low)collide(a,b)
    }
    for(const b of moving){
     if((!b.asleep&&b.seq>=a.seq)||abs(a.y-b.y)>2.34*r)continue;
     if(a.y+a.high<b.y+b.low)continue;
     collide(a,b)
    }
   }
  }
  for(const b of moving){
   b.y=max(-b.low,b.y);b.x=clamp(b.x,-.5-b.left,.5-b.right);
   if(b.support){
    const balanced=b.minX<r*.2&&b.maxX>-r*.2;
    const slip=!balanced&&age-b.contact<.35;
    b.vx*=slip ? .92:.68;b.vz*=.77;b.wx*=.66;b.wy*=.68;b.wz*=slip ? .954:.62;
    b.vy=clamp(b.vy*.72,-.39,.18);
    if(slip)b.wz=clamp(b.wz,-2.55,2.55);
    else b.rest+=dt
   }else b.rest=max(0,b.rest-dt*.45);
   if(b.landed){
    const speed=max(abs(b.vx),abs(b.vy),abs(b.vz),abs(b.wx)*r,abs(b.wy)*r,abs(b.wz)*r);
    if((b.rest>.09&&speed<.115)||(b.support&&age-b.contact>.46))freeze(b)
   }
   // A narrow part wedged between the two side walls can be supported by
   // nearly horizontal normals. Require sustained contact before sleeping.
   if(!b.asleep&&age-b.birth>1.4&&abs(b.vy)<.27){
    b.stuck=(b.stuck||0)+1;
    if(b.stuck>=15){b.landed=true;freeze(b)}
   }else b.stuck=0
  }
  for(let i=moving.length-1;i>=0;i--)if(moving[i].asleep)moving.splice(i,1);
  calm=born===n&&!moving.length
 }
 return {pile:pile,visible:visible,step:step,get radius(){return r},get done(){return calm},get number(){return n},get time(){return age},get height(){return top}}
}
let glass=null,context=null;
function makeTankGPU(){
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 function program(v,f){
  const p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);gl.deleteShader(s)
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('stats');return p
 }
 const live=program(`attribute vec3 position,normal;
attribute vec2 texcoord;
attribute vec4 tangent;
uniform mat3 rot;
uniform vec2 dims; uniform vec3 at; 
varying vec3 pos,n;
varying vec4 tang;
varying vec2 uv;
void main(){
 pos=position;n=normal;tang=tangent;uv=texcoord/256.;

 vec3 q=rot*position;
 vec3 world=at+q*dims.x;
 gl_Position=vec4(world.x*2.,2.*world.y/dims.y-1.,-world.z,1.);
}`,`precision highp float;
varying vec3 pos,n;
varying vec4 tang;
varying vec2 uv;
uniform sampler2D alb,nrm,env;

uniform vec3 tint;
uniform mat3 rot;
vec3 light(vec3 N,vec3 V,vec3 L,vec3 base,float rough,float metal,vec3 radiance){
 vec3 H=normalize(V+L);
 float nv=max(.01,dot(N,V)),nl=max(0.,dot(N,L)),nh=max(0.,dot(N,H));
 float a=rough*rough,a2=a*a,d=1.+nh*nh*(a2-1.),k=(rough+1.)*(rough+1.)*.125;
 float dist=a2/(3.14159*d*d+.0001);
 float vis=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
 vec3 f0=mix(vec3(.044),base,metal);
 vec3 F=f0+(1.-f0)*pow(max(0.,1.-dot(V,H)),5.);
 return radiance*nl*((1.-metal)*(1.-F)*base+F*dist*vis);
}
void main(){
 vec2 coord=fract(uv);
 vec4 skin=texture2D(alb,coord),detail=texture2D(nrm,coord);
 vec3 albedo=mix(skin.rgb,tint,clamp((1.-skin.a)/.75,0.,1.));
 vec3 maps=vec3(1.,detail.b,clamp((1.-detail.a)/.75,0.,1.));
 vec3 nn=normalize(n),T=tang.xyz-dot(tang.xyz,nn)*nn;
 T=normalize(T+vec3(.00001));
 vec3 B=cross(nn,T)*sign(tang.w);
 vec2 bump=detail.rg*2.-1.;
 bump*=.89;
 vec3 N=normalize(rot*(nn*sqrt(max(.015,1.-dot(bump,bump)))+T*bump.x+B*bump.y));
 vec3 V=normalize(vec3(0.,0.,4.)-rot*pos);
 if(dot(N,V)<0.)N=-N;
 float wet=.2;
 float rough=clamp(.24+.62*maps.g,.22,.87);
 float metal=maps.b*.82;
 vec3 base=pow(max(vec3(0.),albedo),vec3(2.2));
 float occ=mix(.47,1.,maps.r);
 vec3 R=reflect(-V,N);
 vec3 refl=texture2D(env,vec2(.5+.434*R.x,.5-.43*R.y)).rgb;
 float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
 float strip=smoothstep(.87,.96,1.-abs(R.y-.48+R.x*.13));
 vec3 rgb=base*(vec3(.30,.34,.42)+N.y*.13+refl*.21)*occ;
 rgb+=light(N,V,normalize(vec3(-.6,.91,.67)),base,rough,metal,vec3(1.13,1.04,.97))*occ;
 rgb+=light(N,V,normalize(vec3(.92,.47,-.6)),base,rough,metal,vec3(.48,.73,1.));
 rgb+=light(N,V,normalize(vec3(.54,-.84,.45)),base,rough,metal,vec3(.25,.22,.24));
 rgb+=refl*refl*(.055+.43*edge+.57*metal+.07*wet)*(1.-.58*rough);
 rgb+=vec3(.82,.95,1.)*strip*(.12+metal*.35+.13*wet)*(1.-rough);
 rgb+=vec3(.26,.61,.78)*edge*.32;
 gl_FragColor=vec4(pow(max(vec3(.0001),rgb),vec3(.454545)),1.);
}`);
 const attr=['position','normal','texcoord','tangent'].map(k=>gl.getAttribLocation(live,k));
 const u={};for(const k of ['rot','at','dims','tint','alb','nrm','env'])u[k]=gl.getUniformLocation(live,k);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.useProgram(live);
 gl.uniform1i(u.alb,0);gl.uniform1i(u.nrm,1);gl.uniform1i(u.env,2);
 let offset=0,environment=null,lastEnv='';
 function bind(i,t){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)}
 function texture(pic){
  const t=gl.createTexture();bind(0,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  {
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic);
   if(!(pic.width&(pic.width-1))&&!(pic.height&(pic.height-1))){
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   }
  }
  return t
 }
 function room(pic){
  if(environment&&lastEnv===pic)return;
  if(environment)gl.deleteTexture(environment);
  environment=texture(pic);lastEnv=pic;bind(2,environment)
 }
 function upload(model){
  const [v,f,t]=model.mesh,groups=[],buffers=[],maps=[];
  function buf(type,data){
   const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);return b
  }
  const vertices=buf(gl.ARRAY_BUFFER,v),tans=buf(gl.ARRAY_BUFFER,t),parts=model.maps.map(()=>[]);
  for(let i=0;i<f.length;i+=3)parts[v[9*f[i]+8]|0].push(f[i],f[i+1],f[i+2]);
  parts.forEach((indices,i)=>{
   if(!indices.length)return;
   const images=model.images[model.maps[i][0]].map(texture);maps.push(...images);
   groups.push({f:buf(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices)),n:indices.length,tex:images})
  });
  return {vertices:vertices,tans:tans,groups:groups,free(){
   for(const b of buffers)gl.deleteBuffer(b);
   for(const t of maps)gl.deleteTexture(t)
  }}
 }
 function attrAt(i,n,type,norm,stride,off){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,norm,stride,off)}
 function mesh(b,a){
  gl.useProgram(live);const obj=a.obj;
  gl.uniformMatrix3fv(u.rot,false,b.m);gl.uniform3f(u.at,b.x,b.y-offset,b.z);gl.uniform3fv(u.tint,a.ink);
  gl.bindBuffer(gl.ARRAY_BUFFER,obj.vertices);
  attrAt(attr[0],3,gl.FLOAT,false,36,0);attrAt(attr[1],3,gl.FLOAT,false,36,12);attrAt(attr[2],2,gl.FLOAT,false,36,24);
  gl.bindBuffer(gl.ARRAY_BUFFER,obj.tans);attrAt(attr[3],4,gl.BYTE,true,4,0);
  for(const g of obj.groups){
   bind(0,g.tex[0]);bind(1,g.tex[1]);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.f);gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_SHORT,0)
  }
  for(const i of attr)gl.disableVertexAttribArray(i)
 }
 // Draw the actual mesh at screen resolution even after it settles.
 // A still frame is retained by the canvas. No tile atlas or proxy sprites.
 function paint(pile,assets,r,H,w,h,scroll){
  offset=scroll;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(live);gl.uniform2f(u.dims,r,H);
  for(const b of pile){
   if(b.y-r*1.04>scroll+H||b.y+r*1.04<scroll)continue;
   const a=assets[b.id];if(a&&a.obj)mesh(b,a)
  }
 }
 function reset(){
  if(environment)gl.deleteTexture(environment);environment=null;lastEnv=''
 }
 return {canvas:canvas,room:room,paint:paint,upload:upload,reset:reset}
}
window.startCollection=function(host,counts,tints,impact,quiet,room){
 const back=document.createElement('canvas');host.appendChild(back);
 const ctx=back.getContext('2d');
 if(!context){try{context=makeTankGPU()}catch(e){context=null}}
 let gpu=context,assets={},ended=false,req=0,last=0,elapsed=0,world,H=0,W=0,h=0,slow=0,low=false;
 function lost(e){e.preventDefault();gpu=null;context=null;assets={};if(glass)glass.hidden=true;wake()}
 if(gpu){glass=gpu.canvas;glass.addEventListener('webglcontextlost',lost);host.appendChild(glass)}
 function wake(){if(!req&&!ended&&!document.hidden)req=requestAnimationFrame(frame)}
 let hintTimer=0,scroll=0,limit=0,velocity=0,drag=null,hinted=false,region=[];
 const rail=document.createElement('div'),thumb=document.createElement('i'),hint=document.createElement('button');
 rail.className='level';rail.appendChild(thumb);host.appendChild(rail);
 hint.type='button';hint.className='lookUp';hint.textContent='↑ 上滑查看';host.appendChild(hint);
 hint.hidden=rail.hidden=true;
 host.tabIndex=0;host.setAttribute('aria-label','洗净的武器');
 function seek(y){
  scroll=clamp(y,0,limit);
  if(scroll>.04)hinted=true;
  if(scroll===0||scroll===limit)velocity=0;
  if(!req)wake()
 }
 function begin(id,y){
  if(drag||!limit)return;
  velocity=0;drag={id:id,y:y,t:performance.now()}
 }
 function move(id,y){
  if(!drag||drag.id!==id)return;
  const now=performance.now(),dy=(drag.y-y)/W;
  velocity=clamp(.38*velocity+.62*dy*1000/max(8,now-drag.t),-5,5);
  drag.t=now;drag.y=y;seek(scroll+dy)
 }
 function release(id,stop){
  if(!drag||drag.id!==id)return;
  if(stop||performance.now()-drag.t>95)velocity=0;
  drag=null;wake()
 }
 function nav(e){
  if(!limit)return;
  const dir={ArrowUp:.18,ArrowDown:-.18,PageUp:H*.82,PageDown:-H*.82,Home:-limit,End:limit}[e.key];
  if(dir!==undefined){e.preventDefault();velocity=0;seek(scroll+dir)}
 }
 host.addEventListener('keydown',nav);
 host.addEventListener('wheel',e=>{
  if(!limit)return;
  e.preventDefault();velocity=0;seek(scroll-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?h:1)/W)
 },{passive:false});
 if(window.PointerEvent){
  host.addEventListener('pointerdown',e=>{
   if(e.button!==0||e.target===hint||drag||!limit)return;
   begin(e.pointerId,e.clientY);try{host.setPointerCapture(e.pointerId)}catch(err){}
  });
  host.addEventListener('pointermove',e=>move(e.pointerId,e.clientY));
  host.addEventListener('pointerup',e=>release(e.pointerId,false));
  for(const type of ['pointercancel','lostpointercapture'])host.addEventListener(type,e=>release(e.pointerId,true))
 }else{
  for(const type of ['touchstart','touchmove','touchend','touchcancel'])host.addEventListener(type,e=>{
   if(e.target===hint||!limit)return;
   if(e.cancelable)e.preventDefault();
   const p=e.changedTouches[0];if(!p)return;
   if(type==='touchstart')begin(p.identifier,p.clientY);
   else if(type==='touchmove')move(p.identifier,p.clientY);
   else release(p.identifier,type==='touchcancel')
  },{passive:false})
 }
 hint.onclick=()=>{velocity=0;seek(scroll+H*.82)};
 function viewport(dt){
  limit=max(0,world.height+.09-H);
  if(!drag&&abs(velocity)>.055){
   scroll=clamp(scroll+velocity*dt,0,limit);velocity*=Math.exp(-6.7*dt);
   if(scroll===0||scroll===limit)velocity=0
  }
  scroll=clamp(scroll,0,limit);
  rail.hidden=limit<=0;hint.hidden=limit<=0||hinted;
  if(limit>0&&!hinted&&!hintTimer)hintTimer=setTimeout(()=>{hinted=true;hint.hidden=true},2400);
  if(limit>0){
   const length=max(6,100*H/(H+limit));
   thumb.style.height=length+'%';thumb.style.bottom=((100-length)*scroll/limit)+'%';
   host.style.setProperty('--mark',(scroll*W%72)+'px')
  }
  region=world.visible(scroll-H*.19,scroll+H*1.19)
 }
 function prepare(i){
  const a=assets[i]={ink:tints[i].map(c=>c/255),loading:true};
  const model=new window.Surface(i,'mini');
  model.tint.splice(0,3,...tints[i]);
  window.loadMaterial(model,()=>{
   if(ended||assets[i]!==a)return;
   a.loading=false;
   if(gpu)try{a.obj=gpu.upload(model)}catch(e){}
   if(!a.obj){
    a.flat=model;a.poses=new Map()
   }
   wake()
  });
  model.ready.then(ok=>{if(!ok&&!ended&&assets[i]===a){a.loading=false;wake()}})
 }
 function resize(){
  const w=host.clientWidth,ht=host.clientHeight;if(!w||!ht)return;
  if(w===W&&ht===h)return;
  W=w;h=ht;H=h/W;
  if(gpu){gpu.reset();gpu.room(room||document.getElementById('room'))}
  world=tankWorld(counts,H,(v,i,y)=>{if(y>=scroll&&y<scroll+H)impact(v,i)});
  scroll=limit=velocity=elapsed=last=0;drag=null;hinted=false;
  tune();wake()
 }
 function tune(){
  const ratio=min(low?2:3,Math.sqrt(3200000/(W*h)),4096/max(W,h));
  back.width=Math.round(W*ratio);back.height=Math.round(h*ratio);ctx.setTransform(back.width/W,0,0,back.height/h,0,0)
 }

 function show(){
  const r=world.radius,size=r*W;
  ctx.clearRect(0,0,W,h);
  if(gpu)gpu.paint(region,assets,r,H,back.width,back.height,scroll);
  const used=new Set();
  for(const b of region.slice().sort((a,b)=>a.z-b.z)){
   const a=assets[b.id],x=(.5+b.x)*W,y=h-(b.y-scroll)*W;
   used.add(b.id);
   const height=max(0,(b.y+b.low)*W);
   if(scroll<.04&&height<size*1.3)window.studio.glow(ctx,x,h-1,size*.96,size*.13,'rgba(0,0,0,'+(.46*(1-height/(size*1.3)))+')','rgba(0,0,0,0)');
   if(!a||!a.flat)continue;
   if(b.y-r*1.04>scroll+H||b.y+r*1.04<scroll)continue;
   const sz=size*2.08;
   // Only the software renderer needs an image per orientation.
   // A sleeping body's final image is valid until it leaves this viewport.
   let decal=a.poses.get(b);
   if(!decal||!decal.settled){
    const m=b.m,pitch=Math.asin(clamp(m[5],-1,1));
    const yaw=Math.atan2(-m[2],m[8]),roll=Math.atan2(-m[3],m[4]);
    const w=b.asleep?min(640,max(360,Math.ceil(sz*back.width/W))):256;
    if(!decal){decal=document.createElement('canvas');a.poses.set(b,decal)}
    if(decal.width!==w)decal.width=decal.height=w;
    const c=decal.getContext('2d'),pixels=c.createImageData(w,w);
    new Uint32Array(pixels.data.buffer).set(a.flat.render(yaw,pitch,roll,w,false));
    c.putImageData(pixels,0,0);decal.settled=b.asleep
   }
   ctx.drawImage(decal,x-sz*.5,y-sz*.5,sz,sz)
  }
  const visibleBodies=new Set(region);
  for(const key in assets){
   const a=assets[key];
   if(a.poses)for(const b of a.poses.keys())if(!visibleBodies.has(b))a.poses.delete(b);
   if(!a.loading&&!used.has(+key)){if(a.obj)a.obj.free();delete assets[key]}
  }
 }
 function frame(t){
  req=0;if(ended||document.hidden||!world)return;
  const dt=last?min(.067,(t-last)/1000):.014;last=t;
  slow=dt>.045?slow+1:max(0,slow-1);
  if(!low&&slow>=12&&!world.done){low=true;tune()}
  if(low&&world.done){low=false;tune()}
  elapsed+=dt;
  while(!world.done&&elapsed>=1/90){world.step();elapsed-=1/90}
  if(quiet||world.height>scroll+H+.8){
   const start=performance.now();
   for(let k=0;k<350&&!world.done&&performance.now()-start<3.5;k++)world.step()
  }
  viewport(dt);
  let waiting=false;
  let allowance=3;
  region.sort((a,b)=>abs(a.y-scroll-H*.5)-abs(b.y-scroll-H*.5));
  for(const b of region)if(!assets[b.id]){
   prepare(b.id);waiting=true;
   if(--allowance===0)break
  }
  show();
  if(!world.done||waiting||abs(velocity)>.055)wake()
 }
 function visibility(){last=0;if(document.hidden){drag=null;velocity=0;cancelAnimationFrame(req);req=0}else wake()}
 window.addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);resize();
 return function(){
  ended=true;clearTimeout(hintTimer);cancelAnimationFrame(req);
  window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);
  if(glass)glass.removeEventListener('webglcontextlost',lost);
  for(const a of Object.values(assets))if(a.obj)a.obj.free();
  if(gpu)gpu.reset();
  assets={};world=null
 }
};

})();