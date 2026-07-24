name := """legacy-play"""
organization := "com.abc"

version := "1.0-SNAPSHOT"

lazy val root = (project in file(".")).enablePlugins(PlayJava)

scalaVersion := "2.13.18"

libraryDependencies ++= Seq(
  guice,
  javaJdbc,
  evolutions,
  "org.postgresql" % "postgresql" % "42.7.3"
)
